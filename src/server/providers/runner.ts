import { createFetchers, type FetchLike } from './fetchers';
import type { MediaInput, SourceScraper, Stream } from './types';

export interface RunProvidersOptions {
  timeoutMs?: number;
  fetch?: FetchLike;
  signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 10_000;

export async function runProviders(
  media: MediaInput,
  providers: readonly SourceScraper[],
  options: RunProvidersOptions = {}
): Promise<Stream[]> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError('timeoutMs must be a positive finite number');
  }

  const fetchers = createFetchers(options.fetch);
  const ordered = providers
    .map((provider, index) => ({ provider, index }))
    .sort((a, b) => b.provider.rank - a.provider.rank || a.index - b.index);

  for (const { provider } of ordered) {
    if (options.signal?.aborted) {
      throw options.signal.reason ?? new Error('Provider run aborted');
    }

    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        const error = new Error(`Provider "${provider.id}" timed out after ${timeoutMs}ms`);
        controller.abort(error);
        reject(error);
      }, timeoutMs);
    });
    const abortPromise = options.signal
      ? new Promise<never>((_, reject) => {
          onAbort = () => {
            const reason = options.signal?.reason ?? new Error('Provider run aborted');
            controller.abort(reason);
            reject(reason);
          };
          options.signal?.addEventListener('abort', onAbort, { once: true });
        })
      : undefined;

    try {
      const scrapePromise = Promise.resolve().then(() =>
        provider.scrape({ media, fetchers, signal: controller.signal })
      );
      const streams = await Promise.race(
        abortPromise ? [scrapePromise, timeoutPromise, abortPromise] : [scrapePromise, timeoutPromise]
      );
      if (Array.isArray(streams) && streams.length > 0) return streams;
    } catch (error) {
      if (options.signal?.aborted) {
        throw options.signal.reason ?? error;
      }
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
      if (onAbort) options.signal?.removeEventListener('abort', onAbort);
    }
  }

  return [];
}
