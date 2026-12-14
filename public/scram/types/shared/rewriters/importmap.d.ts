/**
 * Import maps.
 *
 * An import map is a JSON document of URLs the module loader resolves against
 * the document's base URL - which, proxied, is the proxy's. Each URL in it has
 * to be rewritten the way the module loader would have seen it, or the map
 * points the page at the real origin and matches none of the rewritten URLs
 * the page actually imports from.
 *
 * Known hole: `integrity` is passed through untouched. Its keys are real
 * URLs, which match none of the rewritten ones, so the browser never checks a
 * digest - a module with the wrong one loads. Enforcing it would mean hashing
 * the original bytes ourselves: the body the browser sees is the rewritten
 * module, which no digest the page computed will ever match. `<script
 * integrity>` has the same hole, by the rule that blanks it.
 *
 * https://html.spec.whatwg.org/multipage/webappapis.html#import-maps
 */
import { ScramjetContext } from "../../shared";
import { URLMeta } from "./url";
import { _URL } from "../../shared/snapshot";
/**
 * The URL a static import through the prefix entry `address` gets for `rest`:
 * the browser resolves `rest` against the address as the rewritten map has it.
 */
export declare function prefixImportURL(address: _URL, rest: string, context: ScramjetContext, meta: URLMeta): string;
/**
 * Rewrite an import map's JSON. Throws what `JSON.parse` throws; a map the
 * browser would reject is handed back as it is, for the browser to reject.
 */
export declare function rewriteImportMap(json: string, context: ScramjetContext, meta: URLMeta): string;
/**
 * A specifier map, normalized: its keys resolved where they are URL-like, its
 * addresses parsed (null for one that is invalid, which blocks the specifier),
 * longest key first.
 */
type NormalizedSpecifierMap = {
    key: string;
    address: _URL | null;
}[];
/** The import maps a document has registered, merged and normalized. */
export type ImportMapState = {
    imports: NormalizedSpecifierMap;
    scopes: {
        prefix: string;
        map: NormalizedSpecifierMap;
    }[];
};
/** A resolution: the URL, "blocked" by a null or backtracking entry, or no match. */
export type ImportMapResolution = ImportMapMatch | "blocked" | null;
/**
 * What a map resolved a specifier to. A match through a prefix key also says
 * which address and what was left of the specifier, because that is how the
 * browser builds a static import's URL from the rewritten map - and a dynamic
 * import of the same module has to come out at the same URL to be the same
 * module.
 */
export type ImportMapMatch = {
    url: _URL;
    viaPrefix?: {
        address: _URL;
        rest: string;
    };
};
/**
 * The import maps in `sources` - each the JSON a page wrote, in the order the
 * document registered them - merged into one, first registration winning.
 * A map that does not parse is skipped, the way the browser reports and
 * ignores it.
 */
export declare function parseImportMaps(sources: string[], base: string | _URL): ImportMapState;
/**
 * https://html.spec.whatwg.org/multipage/webappapis.html#resolve-a-module-specifier
 * - the import map half of it, for a module whose URL is `referrer`. Null
 * when no map says anything about the specifier, and the caller resolves it
 * as the URL it is or lets the native refuse it.
 */
export declare function resolveWithImportMaps(state: ImportMapState, specifier: string, referrer: string): ImportMapResolution;
export {};
