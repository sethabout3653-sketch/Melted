import { RawHeaders } from "@mercuryworkshop/proxy-transports";
/**
 * The prefix under which a response's original, unmodified headers ride along
 * beside the ones the browser is actually given.
 *
 * The two consumers of a proxied response disagree, and for around twenty
 * headers there is no single value that satisfies both. The browser must not
 * see the origin's real CSP, COOP or X-Frame-Options or the proxy cannot
 * function, and it must see `Location` and `Link` pointing at the proxy so it
 * resolves them correctly - while the page is entitled to read exactly what the
 * origin sent. So `rewriteResponseHeaders` copies every original under this
 * prefix before it strips and rewrites, and the client-side `Headers`,
 * `XMLHttpRequest` and cache views restore from those copies.
 *
 * Always go through {@link carriedHeaderName} and {@link uncarriedHeaderName}
 * rather than concatenating this. Header names come back lowercased from
 * `Headers` iteration and from `getAllResponseHeaders`, but are written with
 * the origin's own casing, so every comparison against the prefix has to be
 * case-insensitive - which is exactly the sort of thing that gets missed when
 * the literal is spelled out at each site.
 */
export declare const CARRIED_HEADER_PREFIX = "x-scramjet-";
/** The carrier name for an original header: `Link` -> `x-scramjet-Link`. */
export declare function carriedHeaderName(name: string): string;
/** Whether `name` is a carrier, and so must never be shown to the page. */
export declare function isCarriedHeaderName(name: string): boolean;
/**
 * The original header name a carrier stands for, or null when `name` is not a
 * carrier at all.
 */
export declare function uncarriedHeaderName(name: string): string | null;
export declare class ScramjetHeaders {
    headers: {};
    set(key: string, v: string): void;
    append(key: string, v: string): void;
    get(key: string): string | null;
    delete(key: string): void;
    has(key: string): boolean;
    /**
     * The request headers, in the order a browser sends them.
     *
     * Header order is a fingerprint, and Cloudflare reads it. Insertion order
     * is whatever the rewriting happened to do and is not Chrome's -- measured
     * against Chromium 155, same request, same server:
     *
     *   Chromium  sec-ch-ua-platform Accept-Language sec-ch-ua User-Agent
     *             sec-ch-ua-mobile Accept Sec-Fetch-* Referer Accept-Encoding
     *   before    accept accept-language sec-ch-ua sec-ch-ua-mobile
     *             sec-ch-ua-platform user-agent origin referer Sec-Fetch-*
     *             accept-encoding
     *
     * Stable across runs on both sides, so it is a shape and not noise. One
     * order covers GET and POST: the headers only a POST has -- `content-type`,
     * `origin`, `cookie` -- sit at fixed points in the same sequence, which is
     * what makes a single rank table right rather than a coincidence.
     *
     * Anything not listed keeps its insertion order, after everything listed.
     * The list is what was measured; inventing positions for the rest would be
     * guessing at a fingerprint, which is how you get a third order that
     * matches nothing.
     *
     * Only requests: this is the single place an outgoing header list is made
     * (`fetch.ts`), and a response's order belongs to the server.
     */
    toRawHeaders(): RawHeaders;
    toNativeHeaders(): Headers;
    static fromRawHeaders(raw: RawHeaders): ScramjetHeaders;
    static fromNativeHeaders(native: Headers): ScramjetHeaders;
    clone(): ScramjetHeaders;
}
