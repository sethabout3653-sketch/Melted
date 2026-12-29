/**
 * Usage:
 * const streams = await runProviders(media, [
 *   createCustomSource({ id: 'home', name: 'Home server', rank: 1, baseUrl: 'https://media.example/api/streams' }),
 * ]);
 */
export { createFetchers } from './fetchers';
export type { FetchLike, Fetchers } from './fetchers';
export { runProviders } from './runner';
export type { RunProvidersOptions } from './runner';
export { createCustomSource } from './sources/custom';
export type { CustomSourceOptions } from './sources/custom';
export type { MediaInput, ProviderContext, SourceScraper, Stream, StreamCaption } from './types';
