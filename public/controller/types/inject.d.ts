import type { RawHeaders } from "@mercuryworkshop/proxy-transports";
import type { Config } from ".";
import { CookieJar, type ScramjetConfig } from "@mercuryworkshop/scramjet";
type Init = {
    config: Config;
    sjconfig: ScramjetConfig;
    prefix: URL;
    cookies: string;
    yieldGetInjectScripts: (config: Config, sjconfig: ScramjetConfig, prefix: URL, cookieJar: CookieJar, codecEncode: (input: string) => string, codecDecode: (input: string) => string) => any;
    codecEncode: (input: string) => string;
    codecDecode: (input: string) => string;
    initHeaders: RawHeaders;
    /** document.referrer, for a document the proxy served. */
    referrer?: string;
};
export declare function load(init: Init): void;
export {};
