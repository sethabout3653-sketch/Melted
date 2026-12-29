export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface Fetchers {
  fetch: FetchLike;
}

export function createFetchers(fetchImpl: FetchLike = globalThis.fetch.bind(globalThis)): Fetchers {
  return {
    fetch: (input, init) => fetchImpl(input, init),
  };
}
