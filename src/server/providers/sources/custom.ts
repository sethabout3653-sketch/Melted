import type { SourceScraper, Stream, StreamCaption } from '../types';

export interface CustomSourceOptions {
  id: string;
  name: string;
  rank: number;
  baseUrl: string;
  headers?: Record<string, string>;
}

function responseStreams(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') {
    throw new TypeError('Custom source response must contain a streams array');
  }

  const body = payload as { streams?: unknown; data?: unknown };
  if (Array.isArray(body.streams)) return body.streams;
  if (Array.isArray(body.data)) return body.data;
  if (body.data && typeof body.data === 'object' && Array.isArray((body.data as { streams?: unknown }).streams)) {
    return (body.data as { streams: unknown[] }).streams;
  }
  throw new TypeError('Custom source response must contain a streams array');
}

function mapStream(value: unknown): Stream | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  if (typeof item.url !== 'string') return null;

  let url: URL;
  try {
    url = new URL(item.url);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const type =
    item.type === 'hls' || /\.m3u8(?:$|[?#])/i.test(item.url)
      ? 'hls'
      : item.type === 'file'
        ? 'file'
        : null;
  if (!type) return null;

  const headers =
    item.headers && typeof item.headers === 'object' && !Array.isArray(item.headers)
      ? Object.fromEntries(
          Object.entries(item.headers).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
        )
      : undefined;
  const captions: StreamCaption[] | undefined = Array.isArray(item.captions)
    ? item.captions.flatMap((caption): StreamCaption[] => {
        if (!caption || typeof caption !== 'object' || typeof (caption as { url?: unknown }).url !== 'string') {
          return [];
        }
        const value = caption as Record<string, unknown>;
        return [{
          url: value.url as string,
          ...(typeof value.id === 'string' ? { id: value.id } : {}),
          ...(typeof value.label === 'string' ? { label: value.label } : {}),
          ...(typeof value.lang === 'string' ? { lang: value.lang } : {}),
        }];
      })
    : undefined;

  return {
    type,
    url: item.url,
    ...(headers && Object.keys(headers).length ? { headers } : {}),
    ...(captions?.length ? { captions } : {}),
  };
}

export function createCustomSource(options: CustomSourceOptions): SourceScraper {
  const endpoint = new URL(options.baseUrl);
  if (endpoint.protocol !== 'http:' && endpoint.protocol !== 'https:') {
    throw new TypeError('Custom source baseUrl must use HTTP or HTTPS');
  }

  return {
    id: options.id,
    name: options.name,
    rank: options.rank,
    async scrape({ media, fetchers, signal }) {
      const url = new URL(endpoint);
      url.searchParams.set('type', media.type);
      url.searchParams.set('tmdbId', media.tmdbId);
      url.searchParams.set('title', media.title);
      url.searchParams.set('year', String(media.year));
      if (media.type === 'show') {
        if (media.season !== undefined) url.searchParams.set('season', String(media.season));
        if (media.episode !== undefined) url.searchParams.set('episode', String(media.episode));
      }

      const response = await fetchers.fetch(url, { headers: options.headers, signal });
      if (!response.ok) {
        throw new Error(`Custom source "${options.id}" returned HTTP ${response.status}`);
      }

      return responseStreams(await response.json())
        .map(mapStream)
        .filter((stream): stream is Stream => stream !== null);
    },
  };
}
