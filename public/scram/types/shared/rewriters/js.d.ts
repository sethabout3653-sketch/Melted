import { ScramjetContext } from "../../shared";
import { URLMeta } from "./url";
import type { ScramjetClient } from "../../client/index";
type RewriterResult = {
    js: string | Uint8Array;
    map: Uint8Array | null;
    tag: string;
    errors: string[];
};
export declare function rewriteJsInner(js: string | Uint8Array, url: string | null, context: ScramjetContext, meta: URLMeta, isModule?: boolean): RewriterResult;
export declare function rewriteJs(js: string | Uint8Array, url: string | null, context: ScramjetContext, meta: URLMeta, isModule?: boolean, 
/**
 * The client rewriting the script, when a client is. It is handed the
 * sourcemap directly. Without one - the service worker, or code shared
 * with it - the map goes in the script's prelude, and the script hands it
 * to its client itself when it runs.
 */
client?: ScramjetClient, 
/** see {@link eventHandlerPrelude} */
handlerPrelude?: string): string | Uint8Array;
export {};
