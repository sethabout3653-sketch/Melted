import { MovieScrapeContext, ShowScrapeContext } from '@/utils/context';
export declare const zoeBase = "https://zoechip.cc";
export type ZoeChipSourceDetails = {
    type: string;
    link: string;
    sources: string[];
    tracks: string[];
    title: string;
};
export declare function formatSource(ctx: MovieScrapeContext | ShowScrapeContext, source: {
    embed: string;
    episodeId: string;
}): Promise<{
    embedId: string;
    url: any;
} | null | undefined>;
export declare function createZoeChipStreamData(ctx: MovieScrapeContext | ShowScrapeContext, id: string): Promise<{
    embeds: {
        embedId: string;
        url: string;
    }[];
}>;
