import { Caption } from '@/providers/captions';
import { ScrapeContext } from '@/utils/context';
export declare function getSubtitles(ctx: ScrapeContext, id: string, fid: number | undefined, type: 'show' | 'movie', episodeId?: number, seasonId?: number): Promise<Caption[]>;
