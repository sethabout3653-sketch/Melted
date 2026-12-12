import { EmbedScrapeContext } from '@/utils/context';
export declare const vidplayBase = "https://vidplay.online";
export declare const referer = "https://vidplay.online/";
export declare const getDecryptionKeys: (ctx: EmbedScrapeContext) => Promise<string[]>;
export declare const getEncodedId: (ctx: EmbedScrapeContext) => Promise<string>;
export declare const getFuTokenKey: (ctx: EmbedScrapeContext) => Promise<string>;
export declare const getFileUrl: (ctx: EmbedScrapeContext) => Promise<any>;
