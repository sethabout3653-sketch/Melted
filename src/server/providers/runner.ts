// Custom p-stream-style provider builder & runner.
// Supports adding custom sources/embeds AND optionally loading built-in
// sources/embeds from the installed sussy-code/providers (@movie-web/providers) package.

import {
  NotFoundError,
  flags,
  targets,
  type Embed,
  type EmbedRunnerOptions,
  type Fetcher,
  type MetaOutput,
  type ProviderBuilder,
  type ProviderControls,
  type ProviderMakerOptions,
  type RunOutput,
  type RunnerOptions,
  type SourceRunnerOptions,
  type Sourcerer,
  type SourcererOutput,
  type Stream,
  type Targets,
} from './types';

function targetAllowsFlags(target: Targets, itemFlags: string[] | undefined): boolean {
  if (target === targets.ANY || target === targets.NATIVE) return true;
  if (!itemFlags || !itemFlags.length) return true;
  if (target === targets.BROWSER) return itemFlags.includes(flags.CORS_ALLOWED);
  return true;
}

function sourceMediaTypes(source: Sourcerer): Array<'movie' | 'show'> {
  const out: Array<'movie' | 'show'> = [];
  if (typeof source.scrapeMovie === 'function') out.push('movie');
  if (typeof source.scrapeShow === 'function') out.push('show');
  return out;
}

function toSourceMeta(source: Sourcerer): MetaOutput {
  return {
    id: source.id,
    rank: source.rank ?? 0,
    name: source.name,
    type: 'source',
    disabled: source.disabled,
    mediaTypes: sourceMediaTypes(source),
  };
}

function toEmbedMeta(embed: Embed): MetaOutput {
  return {
    id: embed.id,
    rank: embed.rank ?? 0,
    name: embed.name,
    type: 'embed',
    disabled: embed.disabled,
  };
}

function orderByRankAndCustom<T extends { id: string; rank: number }>(items: T[], customOrder?: string[]): T[] {
  if (!customOrder?.length) return [...items].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
  const pos = new Map<string, number>();
  customOrder.forEach((id, i) => pos.set(id, i));
  return [...items].sort((a, b) => {
    const ai = pos.has(a.id) ? (pos.get(a.id) as number) : Number.MAX_SAFE_INTEGER;
    const bi = pos.has(b.id) ? (pos.get(b.id) as number) : Number.MAX_SAFE_INTEGER;
    if (ai !== bi) return ai - bi;
    return (b.rank ?? 0) - (a.rank ?? 0);
  });
}

function createControls(
  sourcesList: Sourcerer[],
  embedsList: Embed[],
  opts: ProviderMakerOptions
): ProviderControls {
  const fetcher = opts.fetcher;
  const proxiedFetcher = opts.proxiedFetcher || opts.fetcher;
  const sourcesById = new Map<string, Sourcerer>();
  const embedsById = new Map<string, Embed>();

  for (const s of sourcesList) {
    if (s?.id && !s.disabled) sourcesById.set(s.id, s);
  }
  for (const e of embedsList) {
    if (e?.id && !e.disabled) embedsById.set(e.id, e);
  }

  const listSources = (): MetaOutput[] =>
    [...sourcesById.values()]
      .filter((s) => targetAllowsFlags(opts.target, s.flags))
      .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
      .map(toSourceMeta);

  const listEmbeds = (): MetaOutput[] =>
    [...embedsById.values()]
      .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
      .map(toEmbedMeta);

  const getMetadata = (id: string): MetaOutput | null => {
    const s = sourcesById.get(id);
    if (s) return toSourceMeta(s);
    const e = embedsById.get(id);
    if (e) return toEmbedMeta(e);
    return null;
  };

  const runSourceScraper = async (runnerOps: SourceRunnerOptions): Promise<SourcererOutput | undefined> => {
    const source = sourcesById.get(runnerOps.id);
    if (!source) throw new Error(`Source "${runnerOps.id}" not found`);
    const isShow = runnerOps.media.type === 'show';
    const fn = isShow ? source.scrapeShow : source.scrapeMovie;
    if (typeof fn !== 'function') {
      throw new NotFoundError(`Source "${source.id}" does not support ${runnerOps.media.type}`);
    }
    const progress = (percentage: number) => {
      runnerOps.events?.update?.({ id: source.id, percentage, status: 'pending' });
    };
    try {
      const output = await (fn as (input: any) => Promise<SourcererOutput>)({
        media: runnerOps.media,
        fetcher,
        proxiedFetcher,
        progress,
      });
      runnerOps.events?.update?.({ id: source.id, percentage: 100, status: 'success' });
      return output;
    } catch (err: any) {
      const isNotFound = err instanceof NotFoundError || err?.name === 'NotFoundError';
      runnerOps.events?.update?.({
        id: source.id,
        percentage: 100,
        status: isNotFound ? 'notfound' : 'failure',
        reason: isNotFound ? err?.message : undefined,
        error: isNotFound ? undefined : err,
      });
      throw err;
    }
  };

  const runEmbedScraper = async (runnerOps: EmbedRunnerOptions) => {
    const embed = embedsById.get(runnerOps.id);
    if (!embed) throw new Error(`Embed "${runnerOps.id}" not found`);
    const progress = (percentage: number) => {
      runnerOps.events?.update?.({ id: embed.id, percentage, status: 'pending' });
    };
    try {
      const output = await embed.scrape({
        url: runnerOps.url,
        fetcher,
        proxiedFetcher,
        progress,
      });
      runnerOps.events?.update?.({ id: embed.id, percentage: 100, status: 'success' });
      return output;
    } catch (err: any) {
      const isNotFound = err instanceof NotFoundError || err?.name === 'NotFoundError';
      runnerOps.events?.update?.({
        id: embed.id,
        percentage: 100,
        status: isNotFound ? 'notfound' : 'failure',
        reason: isNotFound ? err?.message : undefined,
        error: isNotFound ? undefined : err,
      });
      throw err;
    }
  };

  const runAll = async (runnerOps: RunnerOptions): Promise<RunOutput | null> => {
    const mediaType = runnerOps.media.type;
    const candidates = orderByRankAndCustom(
      [...sourcesById.values()].filter(
        (s) =>
          targetAllowsFlags(opts.target, s.flags) &&
          (mediaType === 'movie' ? typeof s.scrapeMovie === 'function' : typeof s.scrapeShow === 'function')
      ),
      runnerOps.sourceOrder
    );

    runnerOps.events?.init?.({ sourceIds: candidates.map((s) => s.id) });

    for (const source of candidates) {
      runnerOps.events?.start?.(source.id);
      try {
        const res = await runSourceScraper({
          id: source.id,
          media: runnerOps.media,
          events: { update: runnerOps.events?.update },
        });
        const directStream: Stream | undefined = Array.isArray(res?.stream) ? res.stream[0] : (res?.stream as any);
        if (directStream) {
          return { sourceId: source.id, stream: directStream };
        }
        const embeds = orderByRankAndCustom(
          (res?.embeds || [])
            .map((e) => ({ ...e, id: e.embedId, rank: embedsById.get(e.embedId)?.rank ?? 0 }))
            .filter((e) => embedsById.has(e.embedId)),
          runnerOps.embedOrder
        );
        if (embeds.length) {
          runnerOps.events?.discoverEmbeds?.({
            sourceId: source.id,
            embeds: embeds.map((e, idx) => ({ id: `${source.id}-${e.embedId}-${idx}`, embedScraperId: e.embedId })),
          });
          for (const emb of embeds) {
            try {
              const embOut = await runEmbedScraper({
                id: emb.embedId,
                url: emb.url,
                events: { update: runnerOps.events?.update },
              });
              if (embOut?.stream?.length) {
                return { sourceId: source.id, embedId: emb.embedId, stream: embOut.stream[0] };
              }
            } catch {}
          }
        }
      } catch {}
    }

    return null;
  };

  return {
    runAll,
    runSourceScraper,
    runEmbedScraper,
    getMetadata,
    listSources,
    listEmbeds,
  };
}

export function buildProviders(): ProviderBuilder {
  let target: Targets = targets.NATIVE;
  let fetcher: Fetcher | null = null;
  let proxiedFetcher: Fetcher | undefined;
  let consistentIpForRequests = false;
  let proxyStreams = false;
  const sources: Sourcerer[] = [];
  const embeds: Embed[] = [];

  const builder: ProviderBuilder = {
    setTarget(t: Targets) {
      target = t;
      return builder;
    },
    setFetcher(f: Fetcher) {
      fetcher = f;
      return builder;
    },
    setProxiedFetcher(f: Fetcher) {
      proxiedFetcher = f;
      return builder;
    },
    addSource(scraper: Sourcerer) {
      if (scraper?.id) sources.push(scraper);
      return builder;
    },
    addEmbed(scraper: Embed) {
      if (scraper?.id) embeds.push(scraper);
      return builder;
    },
    addBuiltinProviders() {
      // Built-in sources/embeds from sussy-code/providers (@movie-web/providers)
      // are registered asynchronously via loadSussyCodeProviders() in engine.ts.
      return builder;
    },
    enableConsistentIpForRequests() {
      consistentIpForRequests = true;
      return builder;
    },
    enableProxyStreams() {
      proxyStreams = true;
      return builder;
    },
    build(): ProviderControls {
      if (!fetcher) {
        throw new Error('buildProviders(): setFetcher() must be called before build()');
      }
      return createControls(sources, embeds, {
        fetcher,
        proxiedFetcher,
        target,
        consistentIpForRequests,
        proxyStreams,
      });
    },
  };

  return builder;
}

export function makeProviders(ops: ProviderMakerOptions): ProviderControls {
  const b = buildProviders().setTarget(ops.target).setFetcher(ops.fetcher);
  if (ops.proxiedFetcher) b.setProxiedFetcher(ops.proxiedFetcher);
  if (ops.consistentIpForRequests) b.enableConsistentIpForRequests();
  if (ops.proxyStreams) b.enableProxyStreams();
  return b.build();
}
