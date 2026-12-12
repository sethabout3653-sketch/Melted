import { ScrapeContext } from '@/utils/context';
export declare function getStreamQualities(ctx: ScrapeContext, apiQuery: object): Promise<{
    qualities: Record<string, StreamFile>;
    fid: number | undefined;
}>;
