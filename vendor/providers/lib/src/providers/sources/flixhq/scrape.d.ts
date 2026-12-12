import { MovieMedia, ShowMedia } from '@/entrypoint/utils/media';
import { ScrapeContext } from '@/utils/context';
export declare function getFlixhqSourceDetails(ctx: ScrapeContext, sourceId: string): Promise<string>;
export declare function getFlixhqMovieSources(ctx: ScrapeContext, media: MovieMedia, id: string): Promise<{
    embed: string;
    episodeId: string;
}[]>;
export declare function getFlixhqShowSources(ctx: ScrapeContext, media: ShowMedia, id: string): Promise<{
    embed: string;
    episodeId: string;
}[]>;
