import { URLMeta } from "./rewriters/url";
import { ScramjetContext } from "../shared";
/**
 * Whether a link is a `fetch` preload - one whose body, like `fetch()`'s, is
 * served to the page as-is.
 */
export declare function isFetchPreload(getAttr: (name: string) => string | null): boolean;
export declare const htmlRules: {
    [key: string]: "*" | string[] | ((...any: any[]) => string | null);
    fn: (value: string, context: ScramjetContext, meta: URLMeta, getAttr: (name: string) => string | null) => string | null;
}[];
