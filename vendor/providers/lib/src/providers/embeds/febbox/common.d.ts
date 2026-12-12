import { MediaTypes } from '@/entrypoint/utils/media';
export declare const febBoxBase = "https://www.febbox.com";
export interface FebboxFileList {
    file_name: string;
    ext: string;
    fid: number;
    oss_fid: number;
    is_dir: 0 | 1;
}
export declare function parseInputUrl(url: string): {
    type: MediaTypes;
    id: string;
    season: number | undefined;
    episode: number | undefined;
};
