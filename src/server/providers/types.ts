// Core types for the custom p-stream-style movie scraper framework.

export type MediaTypes = 'movie' | 'show';

export interface MovieMedia {
  type: 'movie';
  title: string;
  releaseYear: number;
  tmdbId: string;
  imdbId?: string;
}

export interface ShowMedia {
  type: 'show';
  title: string;
  releaseYear: number;
  tmdbId: string;
  imdbId?: string;
  episode: { number: number; tmdbId: string };
  season: { number: number; tmdbId: string; title?: string };
}

export type ScrapeMedia = MovieMedia | ShowMedia;

export type Flags = string;
export const flags = {
  CORS_ALLOWED: 'cors-allowed',
  IP_LOCKED: 'ip-locked',
  CF_BLOCKED: 'cf-blocked',
} as const;

export type Targets = 'browser' | 'native' | 'all' | 'any';
export const targets = {
  BROWSER: 'browser' as Targets,
  NATIVE: 'native' as Targets,
  ALL: 'all' as Targets,
  ANY: 'any' as Targets,
} as const;

export interface StreamFile {
  type: 'mp4';
  url: string;
}

export type Qualities = 'unknown' | '360' | '480' | '720' | '1080' | '4k';

export interface Caption {
  id: string;
  url: string;
  type: 'srt' | 'vtt';
  hasCorsRestrictions: boolean;
  language: string;
}

export interface BaseStream {
  id: string;
  flags: Flags[];
  captions: Caption[];
  headers?: Record<string, string>;
  preferredHeaders?: Record<string, string>;
}

export interface FileBasedStream extends BaseStream {
  type: 'file';
  qualities: Partial<Record<Qualities, StreamFile>>;
}

export interface HlsBasedStream extends BaseStream {
  type: 'hls';
  playlist: string;
}

export type Stream = FileBasedStream | HlsBasedStream;

export interface EmbedOutput {
  stream: Stream[];
}

export interface SourcererEmbed {
  embedId: string;
  url: string;
}

export interface SourcererOutput {
  embeds: SourcererEmbed[];
  stream?: Stream[];
}

export interface MetaOutput {
  id: string;
  rank: number;
  name: string;
  type: 'embed' | 'source';
  disabled?: boolean;
  mediaTypes?: Array<MediaTypes>;
}

export interface RunOutput {
  sourceId: string;
  embedId?: string;
  stream: Stream;
}

export interface FetcherOptions {
  baseUrl?: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  method?: 'GET' | 'POST' | 'HEAD';
  body?: any;
  readHeaders?: string[];
  signal?: AbortSignal;
}

export interface FetcherResponse<T = any> {
  statusCode: number;
  headers: Headers;
  finalUrl: string;
  body: T;
}

export type Fetcher = <T = any>(url: string, ops?: FetcherOptions) => Promise<FetcherResponse<T>>;

export interface ScrapeContext {
  fetcher: Fetcher;
  proxiedFetcher: Fetcher;
  progress: (val: number) => void;
}

export interface MovieScrapeContext extends ScrapeContext {
  media: MovieMedia;
}

export interface ShowScrapeContext extends ScrapeContext {
  media: ShowMedia;
}

export interface EmbedScrapeContext extends ScrapeContext {
  url: string;
}

export interface Sourcerer {
  id: string;
  name: string;
  rank: number;
  disabled?: boolean;
  flags: Flags[];
  scrapeMovie?: (input: MovieScrapeContext) => Promise<SourcererOutput>;
  scrapeShow?: (input: ShowScrapeContext) => Promise<SourcererOutput>;
}

export interface Embed {
  id: string;
  name: string;
  rank: number;
  disabled?: boolean;
  scrape: (input: EmbedScrapeContext) => Promise<EmbedOutput>;
}

export interface FullScraperEvents {
  init?: (evt: { sourceIds: string[] }) => void;
  start?: (id: string) => void;
  update?: (evt: { id: string; percentage: number; status: 'success' | 'failure' | 'notfound' | 'pending'; reason?: string; error?: unknown }) => void;
  discoverEmbeds?: (evt: { sourceId: string; embeds: Array<{ id: string; embedScraperId: string }> }) => void;
}

export interface RunnerOptions {
  media: ScrapeMedia;
  events?: FullScraperEvents;
  sourceOrder?: string[];
  embedOrder?: string[];
}

export interface SourceRunnerOptions {
  media: ScrapeMedia;
  id: string;
  events?: { update?: FullScraperEvents['update'] };
}

export interface EmbedRunnerOptions {
  url: string;
  id: string;
  events?: { update?: FullScraperEvents['update'] };
}

export interface ProviderControls {
  runAll(runnerOps: RunnerOptions): Promise<RunOutput | null>;
  runSourceScraper(runnerOps: SourceRunnerOptions): Promise<SourcererOutput | undefined>;
  runEmbedScraper(runnerOps: EmbedRunnerOptions): Promise<EmbedOutput>;
  getMetadata(id: string): MetaOutput | null;
  listSources(): MetaOutput[];
  listEmbeds(): MetaOutput[];
}

export interface ProviderMakerOptions {
  fetcher: Fetcher;
  proxiedFetcher?: Fetcher;
  target: Targets;
  consistentIpForRequests?: boolean;
  proxyStreams?: boolean;
}

export interface ProviderBuilder {
  setTarget(target: Targets): ProviderBuilder;
  setFetcher(fetcher: Fetcher): ProviderBuilder;
  setProxiedFetcher(fetcher: Fetcher): ProviderBuilder;
  addSource(scraper: Sourcerer): ProviderBuilder;
  addEmbed(scraper: Embed): ProviderBuilder;
  addBuiltinProviders(): ProviderBuilder;
  enableConsistentIpForRequests(): ProviderBuilder;
  enableProxyStreams(): ProviderBuilder;
  build(): ProviderControls;
}

export class NotFoundError extends Error {
  constructor(reason?: string) {
    super(reason || 'Not found');
    this.name = 'NotFoundError';
  }
}

// ---------- App-facing movie stream contract ----------

export interface MovieCaption {
  id: string;
  url: string;
  label: string;
  lang: string;
  source?: string;
  release?: string;
}

export interface MovieStream {
  url: string;
  type: 'hls' | 'file';
  provider: string;
  providerName: string;
  quality?: string;
  headers?: Record<string, string | null>;
  englishVerified?: boolean;
  captions?: MovieCaption[];
  sourceProvider?: string;
  sourceProviderName?: string;
}

export interface ScrapeProgressEvent {
  phase: 'pstream' | 'fallback';
  providerId: string;
  providerName: string;
  state: 'connecting' | 'checking' | 'connected' | 'unavailable' | 'fallback_started';
  message: string;
}

export interface ProviderTask {
  id: string;
  name: string;
  timeout?: number;
  wave?: 1 | 2 | 3;
  mediaTypes?: string[];
  extract: (
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: number | string,
    episode?: number | string
  ) => Promise<MovieStream[]>;
}

export interface ScrapeMovieOptions {
  mode?: 'auto' | 'pstream' | 'fallback';
  onProgress?: (event: ScrapeProgressEvent) => void;
  onPartialStreams?: (streams: MovieStream[]) => void;
  signal?: AbortSignal;
}

export interface AllowedMovieServer {
  id: string;
  name: string;
  match: RegExp;
}
