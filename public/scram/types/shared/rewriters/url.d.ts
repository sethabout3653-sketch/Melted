import { ScramjetContext } from "../../shared";
import { _URL } from "../snapshot";
export type NavigationType = "user" | "link" | "location";
export type RewriteUrlOptions = {
    isModule?: boolean;
    navigateType?: NavigationType;
    topFrame?: string;
    parentFrame?: string;
    isIframe?: string;
    mode?: string;
    credentials?: string;
    destination?: RequestDestination;
};
export type URLMeta = {
    origin: _URL;
    base: _URL;
    /**
     * The URL the browser has for the document `origin` is the URL of: the
     * proxy URL it was loaded from, or the one a history entry has since moved
     * it to. Only a document has one.
     *
     * It is what a navigation to that same document has to go to, rather than
     * to a freshly rewritten URL - see `rewriteUrl`.
     */
    rawUrl?: string;
    topFrameName?: string;
    parentFrameName?: string;
    /**
     * The origin of the document or worker the requests made from here are
     * that environment's own requests, when it is not `origin`'s: a stylesheet
     * or module, whose fonts and imports are fetched by the document that
     * loaded it. It is their Origin, SameSite context and Sec-Fetch-Site, where
     * `origin` - the stylesheet's - is still their referrer's.
     */
    initiatorOrigin?: string;
};
/**
 * A serialized URL split at its fragment: everything before the `#`, and the
 * fragment with its `#` - or null when there is none.
 *
 * Null and empty are different fragments: `page#` has one, and navigating to
 * it scrolls to the top without leaving the document, where `page` reloads.
 * `URL.hash` answers "" for both, so the serialization is read instead. The
 * serializer percent-encodes a `#` anywhere else, so the first one is the
 * delimiter.
 */
export declare function splitFragment(href: string): [string, string | null];
/**
 * Whether `url`, as written, is a fragment-only URL like `#top`: one that
 * names a part of the document it appears in, whatever that document's URL.
 *
 * The URL parser strips leading C0 controls and spaces, and tabs and newlines
 * anywhere, so `" #top"` is one too.
 */
export declare function isFragmentOnly(url: string): boolean;
/**
 * The real URL of the document `meta` describes, with `fragment`, when the
 * rest of the URL is that document's - or null.
 *
 * https://html.spec.whatwg.org/multipage/browsing-the-web.html#navigate -
 * a navigation is to a fragment, and stays in the document, when the target
 * URL has a fragment and *equals the document's URL* without it. The browser
 * makes that comparison on the real URLs, and a freshly rewritten one almost
 * never equals the document's: it carries the query parameters of whoever is
 * navigating now (`$io`, `$rfp`, ...), and the document's carries those of
 * whoever loaded it. So `#x` would reload the page instead of scrolling.
 *
 * Built on the document's own URL instead, the two compare exactly as the
 * site's URLs do, and the browser applies its own rules to them.
 */
export declare function sameDocumentUrl(withoutFragment: string, fragment: string | null, meta: URLMeta): string | null;
/**
 * https://html.spec.whatwg.org/multipage/semantics.html#set-the-frozen-base-url -
 * a base element's href parsed against the document's fallback base URL, or
 * null when it does not set a base URL at all: it does not parse, or it is a
 * `data:` or `javascript:` URL, which the browser ignores.
 */
export declare function frozenBaseUrl(href: string, fallback: string | URL): _URL | null;
/** Longer referrers are cut down to their origin, as Chrome does. */
export declare const MAX_REFERRER_LENGTH = 4096;
export declare function rewriteBlob(url: string, context: ScramjetContext, meta: URLMeta): string;
export declare function unrewriteBlob(url: string, context: ScramjetContext, _meta: URLMeta): string;
export declare function rewriteUrl(url: string | URL, context: ScramjetContext, meta: URLMeta, options?: RewriteUrlOptions): string;
/**
 * The real URL a document moves to when its URL changes without anything
 * being loaded - `history.pushState` and `replaceState` - given a `url` that
 * the document can have its URL rewritten to.
 *
 * A URL that differs from the document's only in its fragment is the
 * document's real URL with that fragment, for the same reason a fragment
 * navigation is (see `sameDocumentUrl`): the entries it makes then compare
 * with it, and with each other, exactly as the site's do.
 *
 * Any other URL is rewritten afresh, as a request the document makes itself,
 * so that it matches the URLs the document's links to it were given.
 */
export declare function rewriteHistoryUrl(url: URL, context: ScramjetContext, meta: URLMeta): string;
/**
 * https://html.spec.whatwg.org/multipage/nav-history-apis.html#can-have-its-url-rewritten
 *
 * A test on the two URLs alone. It says nothing about origins: an
 * about:blank or srcdoc document can take a new fragment, and nothing else,
 * whoever created it - which a comparison of origins gets wrong both ways,
 * since `about:blank#x` has an opaque origin that equals no creator's.
 */
export declare function canHaveItsURLRewritten(document: URL, target: URL): boolean;
export declare function unrewriteUrl(url: string | URL, context: ScramjetContext): string;
