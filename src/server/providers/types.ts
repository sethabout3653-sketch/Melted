import type { Fetchers } from './fetchers';

export type MediaInput = {
  type: 'movie' | 'show';
  tmdbId: string;
  title: string;
  year: number;
  season?: number;
  episode?: number;
};

export interface StreamCaption {
  url: string;
  id?: string;
  label?: string;
  lang?: string;
}

export interface Stream {
  type: 'hls' | 'file';
  url: string;
  headers?: Record<string, string>;
  captions?: StreamCaption[];
}

export interface ProviderContext {
  media: MediaInput;
  fetchers: Fetchers;
  signal: AbortSignal;
}

export interface SourceScraper {
  id: string;
  name: string;
  rank: number;
  scrape(ctx: ProviderContext): Promise<Stream[]>;
}
