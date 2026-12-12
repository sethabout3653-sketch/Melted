import { ScrapeContext } from '@/utils/context';
export declare function search(ctx: ScrapeContext, title: string, seasonNumber?: number): Promise<{
    name: string;
    url: string;
}[]>;
