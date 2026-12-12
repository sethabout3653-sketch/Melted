import { MovieMedia, ShowMedia } from '@/entrypoint/utils/media';
import { ScrapeContext } from '@/utils/context';
export declare function getZoeChipSearchResults(ctx: ScrapeContext, media: MovieMedia | ShowMedia): Promise<({
    title: string;
    year: number;
    id: string;
    type: string;
    href: string;
} | null)[]>;
export declare function getZoeChipMovieID(ctx: ScrapeContext, media: MovieMedia): Promise<string | null>;
export declare function getZoeChipShowID(ctx: ScrapeContext, media: ShowMedia): Promise<string | null>;
