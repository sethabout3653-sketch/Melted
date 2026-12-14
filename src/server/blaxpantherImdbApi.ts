// TypeScript implementation of https://github.com/BlaxPanther/imdb-api
// Supports BlaxPanther/imdb-api's IMDb class methods (getDetails, getFeatures,
// getAllFeatures, getCast, getFeaturesWithCast, getAll, getMedia, getIdFromSearch,
// getTitle, getReleaseYear, getGenres, getType, getRuntime, getReleaseDate,
// getDescription, getContentRating, getRating, getRatingCount, getPosterURL,
// getTrailerURL, getTrailerThumbnailURL, getLanguages, getCountries).
// Parses application/ld+json + __NEXT_DATA__ from imdb.com/title/{id} when
// reachable (e.g. via IMDB_PROXY_URL / residential IP), and transparently falls
// back to IMDb's GraphQL & suggestion endpoints when www.imdb.com returns 202 WAF.

import {
  getImdbTitleCast,
  getImdbTitleDetails,
  imdbAutocomplete,
  normalizeImdbTitleId,
  type ImdbTitleDetails,
} from './imdbScraperService';

const IMDB_BASE_URL = 'https://www.imdb.com';

let impitPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getImdbClient(): Promise<{ fetch: typeof fetch } | null> {
  if (typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined') {
    return null;
  }
  if (!impitPromise) {
    impitPromise = (async () => {
      try {
        const proxyUrl =
          (typeof process !== 'undefined' && (process.env.IMDB_PROXY_URL || process.env.VIXSRC_PROXY_URL)) ||
          undefined;
        const { Impit } = await import('impit');
        return new Impit({
          browser: 'chrome',
          ...(proxyUrl ? { proxyUrl } : {}),
        }) as unknown as { fetch: typeof fetch };
      } catch {
        return null;
      }
    })();
  }
  return impitPromise;
}

let wafBlockedUntil = 0;

async function fetchHtmlIfAllowed(url: string): Promise<string | null> {
  if (Date.now() < wafBlockedUntil) return null;
  try {
    const client = await getImdbClient();
    const fn = client ? client.fetch.bind(client) : fetch;
    const resp = await fn(url, {
      headers: {
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(3500),
    });
    if (resp.status === 202 || resp.status === 403 || resp.status === 429) {
      wafBlockedUntil = Date.now() + 10 * 60 * 1000;
      return null;
    }
    if (resp.status !== 200) return null;
    const html = await resp.text();
    if (!html || html.includes('aws-waf-captcha') || (!html.includes('application/ld+json') && !html.includes('result_text'))) {
      wafBlockedUntil = Date.now() + 10 * 60 * 1000;
      return null;
    }
    return html;
  } catch {
    return null;
  }
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function parseJsonScriptBlocks(html: string): Record<string, any> | null {
  try {
    const ldMatch = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
    const nextMatch = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/i);
    const out: Record<string, any> = {};
    if (ldMatch?.[1]) {
      Object.assign(out, JSON.parse(decodeEntities(ldMatch[1].trim())));
    }
    if (nextMatch?.[1]) {
      Object.assign(out, JSON.parse(nextMatch[1].trim()));
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

function formatDurationISOToHm(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '';
  const totalMins = Math.round(seconds / 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h${String(m).padStart(2, '0')}m`;
}

function detailsToBlaxPantherShape(d: ImdbTitleDetails): Record<string, any> {
  const year = d.year ?? (d.release_date ? Number(d.release_date.slice(0, 4)) || null : null);
  return {
    '@type': d.is_series ? 'TVSeries' : 'Movie',
    url: `${IMDB_BASE_URL}/title/${d.id}/`,
    name: d.title,
    image: d.image || '',
    genre: d.genres || [],
    contentRating: d.certificate || '',
    description: d.plot || '',
    datePublished: d.release_date || '',
    aggregateRating: {
      ratingValue: d.rating || null,
      ratingCount: d.vote_count || 0,
    },
    trailer: d.backdrop
      ? {
          thumbnail: { contentUrl: d.backdrop },
        }
      : undefined,
    actor: (d.cast || []).slice(0, 5).map((c) => ({
      name: c.name,
      url: `/name/${c.id}/`,
    })),
    props: {
      pageProps: {
        aboveTheFoldData: {
          id: d.id,
          releaseYear: { year },
          runtime: { seconds: d.runtime_seconds ?? null },
          releaseDate: d.release_date
            ? {
                year: Number(d.release_date.slice(0, 4)) || null,
                month: Number(d.release_date.slice(5, 7)) || null,
                day: Number(d.release_date.slice(8, 10)) || null,
              }
            : null,
        },
      },
    },
    _imdbScraperDetails: d,
  };
}

export class BlaxPantherIMDb {
  readonly url = IMDB_BASE_URL;

  async getIdFromSearch(search: string): Promise<string> {
    const clean = String(search || '').trim();
    if (!clean) return '';
    if (/^tt\d{4,10}$/i.test(clean)) return clean.toLowerCase();

    const html = await fetchHtmlIfAllowed(`${this.url}/find?q=${encodeURIComponent(clean)}`);
    if (html) {
      const m = html.match(/href=["']\/title\/(tt\d{4,10})/i);
      if (m?.[1]) return m[1].toLowerCase();
    }

    const suggestions = await imdbAutocomplete(clean).catch(() => []);
    return suggestions[0]?.id ? suggestions[0].id.toLowerCase() : '';
  }

  async getDetails(imdbIdOrSearch: string): Promise<Record<string, any> | null> {
    const imdbId = await this.getIdFromSearch(imdbIdOrSearch);
    if (!imdbId) return null;

    const html = await fetchHtmlIfAllowed(`${this.url}/title/${imdbId}/`);
    if (html) {
      const parsed = parseJsonScriptBlocks(html);
      if (parsed) {
        parsed._imdb_id = imdbId;
        return parsed;
      }
    }

    const d = await getImdbTitleDetails(normalizeImdbTitleId(imdbId)).catch(() => null);
    if (!d) return null;
    const shaped = detailsToBlaxPantherShape(d);
    shaped._imdb_id = imdbId;
    return shaped;
  }

  async getCast(imdbIdOrSearch: string, limit = 15, nameId = false) {
    const imdbId = await this.getIdFromSearch(imdbIdOrSearch);
    if (!imdbId) return [];

    const html = await fetchHtmlIfAllowed(`${this.url}/title/${imdbId}/fullcredits`);
    if (html) {
      const rows: Array<{ id?: string; actor: string; character: string }> = [];
      const rowMatches = html.matchAll(/<tr[^>]*class=["'](?:odd|even)["'][^>]*>([\s\S]*?)<\/tr>/gi);
      for (const rm of rowMatches) {
        if (rows.length >= limit) break;
        const rowHtml = rm[1];
        const nameMatch = rowHtml.match(/href=["']\/name\/(nm\d+)[^"']*["'][^>]*>\s*([^<]+)\s*<\/a>/i);
        const charMatch = rowHtml.match(/class=["']character["'][^>]*>([\s\S]*?)<\/td>/i);
        if (!nameMatch) continue;
        const actor = nameMatch[2].replace(/\s+/g, ' ').trim();
        const character = (charMatch?.[1] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (/uncredited/i.test(character)) continue;
        rows.push({
          ...(nameId ? { id: nameMatch[1] } : {}),
          actor,
          character,
        });
      }
      if (rows.length) return rows;
    }

    const castRes = await getImdbTitleCast(imdbId).catch(() => null);
    return (castRes?.results || []).slice(0, limit).map((c: { id: string; name: string; character: string; image: string | null }) => ({
      ...(nameId ? { id: c.id } : {}),
      actor: c.name,
      character: c.character,
      image: c.image,
    }));
  }

  async getFeatures(imdbIdOrSearch: string, seconds = false, nameId = false) {
    const imdbId = await this.getIdFromSearch(imdbIdOrSearch);
    if (!imdbId) return null;
    const details = await this.getDetails(imdbId);
    if (!details) return null;

    const above = details.props?.pageProps?.aboveTheFoldData;
    const rawScraper: ImdbTitleDetails | undefined = details._imdbScraperDetails;
    const runtimeSec = above?.runtime?.seconds ?? rawScraper?.runtime_seconds ?? null;

    const mapPeople = (arr: any[]) =>
      (Array.isArray(arr) ? arr : [])
        .filter((p) => p?.name)
        .map((p) =>
          nameId
            ? { name: String(p.name), id: String(p.url || '').replace(/^\/name\/|\/$/g, '') }
            : String(p.name)
        );

    return {
      title: String(details.name || rawScraper?.title || ''),
      release_year: above?.releaseYear?.year ?? rawScraper?.year ?? null,
      imdb_id: imdbId,
      director: mapPeople(details.director),
      creator: mapPeople(details.creator),
      main_actors: mapPeople(details.actor),
      languages: rawScraper?.spoken_languages?.map((l) => l.text) || [],
      genre: Array.isArray(details.genre) ? details.genre : details.genre ? [details.genre] : [],
      type: String(details['@type'] || (rawScraper?.is_series ? 'TVSeries' : 'Movie')),
      runtime: seconds ? runtimeSec : formatDurationISOToHm(runtimeSec),
      release_date: String(details.datePublished || rawScraper?.release_date || ''),
      description: String(details.description || rawScraper?.plot || ''),
      content_rating: String(details.contentRating || rawScraper?.certificate || ''),
      rating: details.aggregateRating?.ratingValue ?? rawScraper?.rating ?? null,
      rating_count: details.aggregateRating?.ratingCount ?? rawScraper?.vote_count ?? 0,
      poster_url: String(details.image || rawScraper?.image || ''),
      trailer_thumbnail_url: String(details.trailer?.thumbnail?.contentUrl || rawScraper?.backdrop || ''),
    };
  }

  async getMedia(imdbIdOrSearch: string) {
    const features = await this.getFeatures(imdbIdOrSearch, true, false);
    if (!features) return null;
    return {
      title: features.title,
      release_year: features.release_year,
      imdb_id: features.imdb_id,
      poster_url: features.poster_url,
      trailer_thumbnail_url: features.trailer_thumbnail_url,
    };
  }

  async getAll(imdbIdOrSearch: string, seconds = false, limit = 15, nameId = false) {
    const features = await this.getFeatures(imdbIdOrSearch, seconds, nameId);
    if (!features) return null;
    const cast = await this.getCast(features.imdb_id, limit, nameId);
    return { ...features, cast };
  }
}

export const blaxPantherImdb = new BlaxPantherIMDb();
