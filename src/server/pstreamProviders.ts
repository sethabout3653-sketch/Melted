import {
  makeProviders,
  makeStandardFetcher,
  targets,
  getBuiltinSources,
  getBuiltinExternalSources,
  getBuiltinEmbeds,
  type MovieMedia,
  type ShowMedia,
  type Stream,
  type ScrapeMedia,
} from '@mzazimhenga/providers';

import {
  NON_ENGLISH_NAME_REGEX,
  isEnglishLanguageTag,
  type MovieCaption,
  type MovieStream,
  type ProviderTask,
} from './x8rrMoviesEngine';

const TMDB_DEFAULT_KEY = 'e378bd904d6b4952f9261f8f27882a9c';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

function getTmdbKey(): string {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || TMDB_DEFAULT_KEY;
    }
  } catch {}
  return TMDB_DEFAULT_KEY;
}

// Cloudflare Workers throws TypeError on RequestInit.credentials / mode and
// requires unbound-safe globalThis.fetch — strip those props up front.
function edgeSafeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const cleanInit: RequestInit = { ...(init || {}) };
  delete (cleanInit as any).credentials;
  delete (cleanInit as any).mode;
  return (globalThis as any).fetch(input, cleanInit);
}

const pstreamControls = makeProviders({
  fetcher: makeStandardFetcher(edgeSafeFetch as any),
  target: targets.ANY,
  externalSources: 'all',
});

const tmdbMediaCache = new Map<string, ScrapeMedia | null>();

async function resolveScrapeMedia(
  type: 'movie' | 'tv',
  tmdbId: string,
  season?: number | string,
  episode?: number | string
): Promise<ScrapeMedia | null> {
  const key = `${type}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  if (tmdbMediaCache.has(key)) return tmdbMediaCache.get(key) ?? null;
  let media: ScrapeMedia | null = null;
  try {
    const apiKey = getTmdbKey();
    const headers = { 'User-Agent': UA };
    if (type === 'movie') {
      const r = await fetch(`https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${apiKey}`, {
        headers,
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok) {
        const d: any = await r.json();
        media = {
          type: 'movie',
          title: String(d?.title || d?.original_title || ''),
          releaseYear: Number(String(d?.release_date || '').slice(0, 4)) || 0,
          tmdbId: String(tmdbId),
          imdbId: typeof d?.imdb_id === 'string' ? d.imdb_id : undefined,
        } as MovieMedia;
      }
    } else {
      const [showRes, extRes] = await Promise.allSettled([
        fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${apiKey}`, {
          headers,
          signal: AbortSignal.timeout(8000),
        }).then((r) => (r.ok ? r.json() : null)),
        fetch(`https://api.themoviedb.org/3/tv/${tmdbId}/external_ids?api_key=${apiKey}`, {
          headers,
          signal: AbortSignal.timeout(8000),
        }).then((r) => (r.ok ? r.json() : null)),
      ]);
      const show: any = showRes.status === 'fulfilled' ? showRes.value : null;
      const ext: any = extRes.status === 'fulfilled' ? extRes.value : null;
      if (show) {
        const seasonNum = Math.max(1, Number(season) || 1);
        const episodeNum = Math.max(1, Number(episode) || 1);
        media = {
          type: 'show',
          title: String(show?.name || show?.original_name || ''),
          releaseYear: Number(String(show?.first_air_date || '').slice(0, 4)) || 0,
          tmdbId: String(tmdbId),
          imdbId: typeof ext?.imdb_id === 'string' ? ext.imdb_id : undefined,
          season: { number: seasonNum, tmdbId: String(tmdbId) },
          episode: { number: episodeNum, tmdbId: String(tmdbId) },
        } as ShowMedia;
      }
    }
  } catch {}
  if (media && !media.title) media = null;
  tmdbMediaCache.set(key, media);
  if (tmdbMediaCache.size > 300) {
    const oldest = tmdbMediaCache.keys().next().value;
    if (oldest) tmdbMediaCache.delete(oldest);
  }
  return media;
}

function mapCaptions(captions: Stream['captions'] | undefined, prefix: string): MovieCaption[] {
  if (!Array.isArray(captions)) return [];
  const out: MovieCaption[] = [];
  for (const c of captions) {
    const url = String((c as any)?.url || '');
    if (!/^https?:\/\//i.test(url)) continue;
    const langRaw = String((c as any)?.language || (c as any)?.lang || '').trim();
    const lang = langRaw.toLowerCase().split(/[-_]/)[0] || 'en';
    const label = langRaw || (lang === 'en' ? 'English' : lang.toUpperCase());
    if (!isEnglishLanguageTag(lang) && !/\benglish\b/i.test(label)) continue;
    out.push({
      id: `${prefix}-${(c as any)?.id || out.length}`,
      url,
      label: /\benglish\b/i.test(label) || /^en/i.test(lang) ? 'English' : label,
      lang: 'en',
      source: prefix,
    });
  }
  return out;
}

function convertPstreamStreams(streams: Stream[], providerId: string, providerName: string): MovieStream[] {
  const out: MovieStream[] = [];
  for (const s of streams) {
    if (!s) continue;
    const tagText = `${s.id || ''} ${(Array.isArray(s.flags) ? s.flags.join(' ') : '')} ${(s as any).playlist || ''}`;
    if (NON_ENGLISH_NAME_REGEX.test(tagText) || !isEnglishLanguageTag(s.id)) continue;
    const headers: Record<string, string | null> | undefined =
      s.headers || s.preferredHeaders ? { ...(s.preferredHeaders || {}), ...(s.headers || {}) } : undefined;
    const captions = mapCaptions(s.captions, providerId);

    if (s.type === 'hls' && s.playlist && /^https?:\/\//i.test(s.playlist)) {
      out.push({
        url: s.playlist,
        type: 'hls',
        provider: providerId,
        providerName,
        ...(headers ? { headers } : {}),
        ...(captions.length ? { captions } : {}),
      });
    } else if (s.type === 'file' && s.qualities) {
      const order: Array<'4k' | '1080' | '720' | '480' | '360' | 'unknown'> = ['4k', '1080', '720', '480', '360', 'unknown'];
      for (const q of order) {
        const file = (s.qualities as any)[q];
        if (file?.url && /^https?:\/\//i.test(file.url)) {
          out.push({
            url: file.url,
            type: 'file',
            quality: q === 'unknown' ? undefined : q === '4k' ? '2160p' : `${q}p`,
            provider: providerId,
            providerName,
            ...(headers ? { headers } : {}),
            ...(captions.length ? { captions } : {}),
          });
          break;
        }
      }
    }
  }
  return out;
}

interface CachedSourceEmbeds {
  at: number;
  embeds: Array<{ embedId: string; url: string }>;
}
const sourceEmbedListCache = new Map<string, CachedSourceEmbeds>();

function embedsCacheKey(sourceId: string, media: ScrapeMedia): string {
  return `${sourceId}:${media.type}:${media.tmdbId}:${media.type === 'show' ? `${media.season?.number}:${media.episode?.number}` : ''}`;
}

async function getSourceEmbedsCached(sourceId: string, media: ScrapeMedia): Promise<Array<{ embedId: string; url: string }>> {
  const key = embedsCacheKey(sourceId, media);
  const hit = sourceEmbedListCache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.embeds;
  const out = await pstreamControls.runSourceScraper({ id: sourceId, media });
  const embeds = Array.isArray(out.embeds) ? out.embeds : [];
  sourceEmbedListCache.set(key, { at: Date.now(), embeds });
  if (sourceEmbedListCache.size > 300) {
    const oldest = sourceEmbedListCache.keys().next().value;
    if (oldest) sourceEmbedListCache.delete(oldest);
  }
  return embeds;
}

function makePstreamSourceTask(sourceId: string, displayName: string): ProviderTask {
  const fullId = `pstream-${sourceId}`;
  return {
    id: fullId,
    name: displayName,
    timeout: 18000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const media = await resolveScrapeMedia(type, tmdbId, season, episode);
        if (!media) return [];

        const out = await pstreamControls.runSourceScraper({ id: sourceId, media });
        const collected: MovieStream[] = [];
        if (Array.isArray(out.stream) && out.stream.length > 0) {
          collected.push(...convertPstreamStreams(out.stream, fullId, displayName));
        }

        if (Array.isArray(out.embeds) && out.embeds.length > 0) {
          sourceEmbedListCache.set(embedsCacheKey(sourceId, media), { at: Date.now(), embeds: out.embeds });
          const validEmbeds = out.embeds
            .filter((e) => !/latino|spanish|hindi/i.test(e.embedId || '') && isEnglishLanguageTag(e.embedId))
            .slice(0, 16);

          const embedResults = await Promise.all(
            validEmbeds.map(async (embed) => {
              try {
                const eo = await pstreamControls.runEmbedScraper({ id: embed.embedId, url: embed.url });
                const embedMeta = pstreamControls.getMetadata(embed.embedId);
                const label = embedMeta?.name ? `${displayName} · ${embedMeta.name}` : displayName;
                return convertPstreamStreams(eo.stream || [], `${fullId}-${embed.embedId}`, label);
              } catch (e: any) {
                return [];
              }
            })
          );
          for (const list of embedResults) collected.push(...list);
        }

        return collected;
      } catch (e: any) {
        return [];
      }
    },
  };
}

function makePstreamEmbedTask(
  sourceId: string,
  sourceName: string,
  embedId: string,
  embedLabel: string
): ProviderTask {
  const fullId = `pstream-${sourceId}-${embedId}`;
  return {
    id: fullId,
    name: `${sourceName} · ${embedLabel}`,
    timeout: 15000,
    extract: async (type, tmdbId, season, episode) => {
      try {
        const media = await resolveScrapeMedia(type, tmdbId, season, episode);
        if (!media) return [];
        const embeds = await getSourceEmbedsCached(sourceId, media);
        const matching = embeds.filter((e) => e.embedId === embedId);
        if (!matching.length) return [];

        const results = await Promise.all(
          matching.map(async (embed) => {
            try {
              const eo = await pstreamControls.runEmbedScraper({ id: embed.embedId, url: embed.url });
              return convertPstreamStreams(eo.stream || [], fullId, `${sourceName} · ${embedLabel}`);
            } catch {
              return [];
            }
          })
        );
        return results.flat();
      } catch {
        return [];
      }
    },
  };
}

function buildAllPstreamProviders(): { tasks: ProviderTask[]; sources: ProviderTask[] } {
  const tasks: ProviderTask[] = [];
  const sources: ProviderTask[] = [];
  const registeredIds = new Set<string>();

  // Source tasks are built ONLY from ids the controls registry actually
  // has registered — builtin-list ids that aren't registered in controls
  // fail with "Source with ID not found" at scrape time.
  const controlSourceMetas = pstreamControls.listSources();
  const registeredSourceIds = new Set(controlSourceMetas.map((s) => s.id));
  const allSources = [...getBuiltinSources(), ...getBuiltinExternalSources()].filter((s) => registeredSourceIds.has(s.id));
  for (const s of controlSourceMetas) {
    if (!allSources.some((x) => x.id === s.id)) {
      allSources.push({ id: s.id, name: s.name } as any);
    }
  }

  const allEmbeds = [...getBuiltinEmbeds()];
  for (const e of pstreamControls.listEmbeds()) {
    if (!allEmbeds.some((x) => x.id === e.id)) {
      allEmbeds.push(e as any);
    }
  }

  // 1. Standalone Source Servers — each runs EVERY embed for that source
  // internally, so these alone already cover the combo tasks below.
  for (const src of allSources) {
    const fullId = `pstream-${src.id}`;
    if (!registeredIds.has(fullId)) {
      registeredIds.add(fullId);
      const task = makePstreamSourceTask(src.id, `P-Stream · ${src.name || src.id}`);
      tasks.push(task);
      sources.push(task);
    }
  }

  // 2. Source + Embed Combo Servers
  for (const src of allSources) {
    for (const embed of allEmbeds) {
      const fullId = `pstream-${src.id}-${embed.id}`;
      if (!registeredIds.has(fullId)) {
        registeredIds.add(fullId);
        tasks.push(
          makePstreamEmbedTask(src.id, `P-Stream ${src.name || src.id}`, embed.id, embed.name || embed.id)
        );
      }
    }
  }

  // 3. Standalone Embed Scraper Servers
  for (const embed of allEmbeds) {
    const fullId = `pstream-embed-${embed.id}`;
    if (!registeredIds.has(fullId)) {
      registeredIds.add(fullId);
      tasks.push({
        id: fullId,
        name: `P-Stream · ${embed.name || embed.id}`,
        timeout: 15000,
        extract: async (type, tmdbId, season, episode) => {
          try {
            const media = await resolveScrapeMedia(type, tmdbId, season, episode);
            if (!media) return [];
            const results: MovieStream[] = [];
            for (const s of allSources) {
              const embeds = await getSourceEmbedsCached(s.id, media);
              const matching = embeds.filter((e) => e.embedId === embed.id);
              for (const m of matching) {
                try {
                  const eo = await pstreamControls.runEmbedScraper({ id: m.embedId, url: m.url });
                  results.push(
                    ...convertPstreamStreams(eo.stream || [], fullId, `P-Stream · ${embed.name || embed.id}`)
                  );
                } catch {}
              }
            }
            return results;
          } catch {
            return [];
          }
        },
      });
    }
  }

  return { tasks, sources };
}

const PSTREAM_BUILT = buildAllPstreamProviders();
export const PSTREAM_MOVIE_PROVIDERS: ProviderTask[] = PSTREAM_BUILT.tasks;
/** Standalone source tasks only (each internally tries all its embeds). */
export const PSTREAM_SOURCE_PROVIDERS: ProviderTask[] = PSTREAM_BUILT.sources;
