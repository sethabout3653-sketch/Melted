import type { ScrapeContext } from '@/utils/context';
export declare function getEmbeds(ctx: ScrapeContext, targetEpisode: {
    number: string;
    url?: string;
}): Promise<{
    embedId: string;
    url: string;
}[]>;
