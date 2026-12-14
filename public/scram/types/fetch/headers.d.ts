import { ScramjetHeaders } from "../shared";
import { ScramjetFetchHandler, ScramjetFetchParsed, ScramjetFetchRequest } from ".";
import { RawHeaders } from "@mercuryworkshop/proxy-transports";
export declare function attachCarriedHeaders(headers: ScramjetHeaders, rawHeaders: RawHeaders): void;
export declare function rewriteResponseHeaders(handler: ScramjetFetchHandler, request: ScramjetFetchRequest, parsed: ScramjetFetchParsed, rawHeaders: RawHeaders): Promise<ScramjetHeaders>;
/**
 * The Referer header a request is sent with, or null for none.
 *
 * https://w3c.github.io/webappsec-referrer-policy/#determine-requests-referrer
 */
export declare function determineReferrer(handler: ScramjetFetchHandler, request: ScramjetFetchRequest, parsed: ScramjetFetchParsed): string | null;
/**
 * What document.referrer reads in a document served for this request.
 *
 * That is the Referer it was requested with - except after a redirect, where
 * Chrome puts that Referer through the policy the navigation started out with
 * rather than the one the redirects left it with.
 */
export declare function documentReferrer(parsed: ScramjetFetchParsed): string;
export declare function rewriteRequestHeaders(request: ScramjetFetchRequest, handler: ScramjetFetchHandler, parsed: ScramjetFetchParsed): ScramjetHeaders;
/**
 * The site URL of the page (or worker) that initiated this request, or
 * undefined for one the browser started itself. Its origin is the request's
 * Origin, SameSite context and Sec-Fetch-Site, whatever the referrer policy.
 *
 * What the browser hands over is believed first: for a subresource, the
 * client that asked for it; for a navigation, the document it came from,
 * which is its referrer where the policy left that whole - its client is the
 * frame being navigated. `$io`, stamped by the page's own code, only stands
 * in where the browser says nothing: a referrer cut down by its policy, a
 * client that is an about:srcdoc or an about:blank, a top-level navigation
 * with no client. The client of a navigation comes last, after `$io`: it is
 * a document the frame is leaving, often not the one that sent it there.
 */
export declare function resolveFetchInitiatorUrl(request: ScramjetFetchRequest, parsed: ScramjetFetchParsed, handler: ScramjetFetchHandler): URL | undefined;
/**
 * Compute the immediate Sec-Fetch-Site relation between an initiator origin and
 * a destination URL.
 *
 * - "same-origin" if scheme + host + port match exactly.
 * - "same-site" if scheme matches and the registrable domains match.
 * - "cross-site" otherwise.
 */
export declare function computeFetchSite(originUrl: URL, destUrl: URL): "same-origin" | "same-site" | "cross-site";
/**
 * Combine two Sec-Fetch-Site classifications, returning the "worst" (least
 * trusted) of the two. Used when propagating state through redirect chains.
 */
export declare function worstFetchSite(a: "none" | "same-origin" | "same-site" | "cross-site", b: "none" | "same-origin" | "same-site" | "cross-site"): "none" | "same-origin" | "same-site" | "cross-site";
export declare function registrableDomain(hostname: string): string;
