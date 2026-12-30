import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const pkgDir = path.resolve(process.cwd(), 'node_modules/@movie-web/providers');
if (!fs.existsSync(pkgDir)) {
  process.exit(0);
}

const libDir = path.join(pkgDir, 'lib');
const esmOut = path.join(libDir, 'index.js');
const cjsOut = path.join(libDir, 'index.umd.cjs');
const dtsOut = path.join(libDir, 'index.d.ts');

const esbuild = require('esbuild');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
const external = Object.keys(pkg.dependencies || {});

fs.mkdirSync(libDir, { recursive: true });

const common = {
  entryPoints: [path.join(pkgDir, 'src/index.ts')],
  bundle: true,
  platform: 'neutral',
  mainFields: ['module', 'main'],
  external,
  alias: { '@': path.join(pkgDir, 'src') },
  target: 'es2021',
};

esbuild.buildSync({ ...common, format: 'esm', outfile: esmOut });
esbuild.buildSync({ ...common, format: 'cjs', outfile: cjsOut });

// Node.js strict ESM requires explicit .js extensions on crypto-js subpath imports.
let esmCode = fs.readFileSync(esmOut, 'utf8');
esmCode = esmCode.replace(/from\s+(['"])(crypto-js\/[^'"]+?)(?<!\.js)\1/g, 'from $1$2.js$1');
fs.writeFileSync(esmOut, esmCode, 'utf8');

const dtsContent = `export type MediaTypes = 'movie' | 'show';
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
export type Targets = 'browser' | 'native' | 'all' | 'any';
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
export type Fetcher = (url: string, ops?: any) => Promise<any>;
export type DefaultedFetcherOptions = Record<string, any>;
export type FetcherOptions = Record<string, any>;
export type FetcherResponse = any;
export type MovieScrapeContext = any;
export type ShowScrapeContext = any;
export type EmbedScrapeContext = any;
export type ScrapeContext = any;
export type SourcererOptions = any;
export type EmbedOptions = any;
export type FullScraperEvents = any;
export interface RunnerOptions {
  media: ScrapeMedia;
  events?: any;
  sourceOrder?: string[];
  embedOrder?: string[];
}
export interface SourceRunnerOptions {
  media: ScrapeMedia;
  id: string;
  events?: any;
}
export interface EmbedRunnerOptions {
  url: string;
  id: string;
  events?: any;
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
  addSource(scraper: any): ProviderBuilder;
  addEmbed(scraper: any): ProviderBuilder;
  addBuiltinProviders(): ProviderBuilder;
  enableConsistentIpForRequests(): ProviderBuilder;
  enableProxyStreams(): ProviderBuilder;
  build(): ProviderControls;
}
export declare class NotFoundError extends Error {
  constructor(reason?: string);
}
export declare const flags: Record<string, Flags>;
export declare const targets: {
  BROWSER: Targets;
  NATIVE: Targets;
  ALL: Targets;
  ANY: Targets;
};
export declare function makeProviders(ops: ProviderMakerOptions): ProviderControls;
export declare function buildProviders(): ProviderBuilder;
export declare function getBuiltinSources(): any[];
export declare function getBuiltinExternalSources(): any[];
export declare function getBuiltinEmbeds(): any[];
export declare function gatherAllSources(): any[];
export declare function gatherAllEmbeds(): any[];
export declare function makeStandardFetcher(f: typeof fetch): Fetcher;
export declare function makeSimpleProxyFetcher(url: string, f: typeof fetch): Fetcher;
`;

fs.writeFileSync(dtsOut, dtsContent, 'utf8');
console.log('Built @movie-web/providers into lib/');
