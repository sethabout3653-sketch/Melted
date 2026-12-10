import {
  listMovieProvidersAsync,
  type ProviderTask,
} from './x8rrMoviesEngine';

// P-Stream sources and embeds are discovered dynamically at runtime inside
// x8rrMoviesEngine.ts via @mzazimhenga/providers (listSources + listEmbeds
// with externalSources: 'all' and consistentIpForRequests: true).
// No hardcoded P-Stream server or embed lists live here.
export const PSTREAM_MOVIE_PROVIDERS: ProviderTask[] = [];

export async function discoverPstreamProviders() {
  return listMovieProvidersAsync();
}
