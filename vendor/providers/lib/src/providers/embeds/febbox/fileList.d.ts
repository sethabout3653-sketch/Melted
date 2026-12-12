import { MediaTypes } from '@/entrypoint/utils/media';
import { FebboxFileList } from '@/providers/embeds/febbox/common';
import { EmbedScrapeContext } from '@/utils/context';
export declare function getFileList(ctx: EmbedScrapeContext, shareKey: string, parentId?: number): Promise<FebboxFileList[]>;
export declare function getStreams(ctx: EmbedScrapeContext, shareKey: string, type: MediaTypes, season?: number, episode?: number): Promise<FebboxFileList[]>;
