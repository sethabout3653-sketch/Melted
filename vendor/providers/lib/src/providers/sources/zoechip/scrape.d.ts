import { ShowMedia } from '@/entrypoint/utils/media';
import { MovieScrapeContext, ScrapeContext, ShowScrapeContext } from '@/utils/context';
export declare function getZoeChipSources(ctx: MovieScrapeContext | ShowScrapeContext, id: string): Promise<{
    embed: string;
    episodeId: string;
}[]>;
export declare function getZoeChipSourceURL(ctx: ScrapeContext, sourceID: string): Promise<string | null>;
export declare function getZoeChipSeasonID(ctx: ScrapeContext, media: ShowMedia, showID: string): Promise<string | null>;
export declare function getZoeChipEpisodeID(ctx: ScrapeContext, media: ShowMedia, seasonID: string): Promise<string | null>;
