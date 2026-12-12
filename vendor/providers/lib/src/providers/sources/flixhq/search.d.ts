import { MovieMedia, ShowMedia } from '@/entrypoint/utils/media';
import { ScrapeContext } from '@/utils/context';
export declare function getFlixhqId(ctx: ScrapeContext, media: MovieMedia | ShowMedia): Promise<string | null>;
