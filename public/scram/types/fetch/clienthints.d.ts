/**
 * Client hints: `Accept-CH`, `Critical-CH`, and the `Sec-CH-UA-*` request
 * headers.
 *
 * https://wicg.github.io/client-hints-infrastructure/
 *
 * A browser sends three low-entropy hints to everyone -- `Sec-CH-UA`,
 * `Sec-CH-UA-Mobile`, `Sec-CH-UA-Platform` -- and the high-entropy ones only to
 * an origin that asked for them by name in an `Accept-CH` response header.
 *
 * If that response also names them in `Critical-CH`, the browser throws the
 * response away and reissues the request with the hints attached, so the server
 * never has to act on a reply it considers incomplete. rateyourmusic's
 * challenge does exactly this, which is why its recorded journey holds two 403s
 * for the same URL and not one.
 *
 * The low-entropy three arrive on their own: the guest's own fetch is made by
 * the browser, which attaches them, and they survive into `initialHeaders`. The
 * high-entropy ones never do, because the origin that asked for them is the
 * proxy's, not the target's -- so under the proxy an origin would ask, and be
 * answered by a client that appears to have ignored it, forever.
 *
 * Measured on rateyourmusic, which is behind a Cloudflare managed challenge:
 * the direct load answers `orchestrate/chl_page/v1` with nine `Sec-CH-UA-*`
 * headers and the proxied load with three. That request is where Cloudflare
 * chooses which checks to run, and the two loads were being given different
 * programs.
 *
 * The values come from `navigator.userAgentData.getHighEntropyValues()` in
 * whichever realm the fetch handler runs in -- a service worker has it too --
 * so they describe the browser that is actually running, and nothing has to be
 * kept in sync with the page.
 */
import { ScramjetHeaders } from "../shared";
import type { ScramjetFetchParsed } from ".";
/**
 * Ask the browser for its high-entropy values, once.
 *
 * Awaited on the fetch path rather than resolved at module load: a hint that is
 * not ready yet is a hint that silently does not get sent, and the request it
 * would have gone on is the one that matters.
 */
export declare function readyClientHints(): Promise<void>;
/**
 * Whether Chrome sends client hints to `url` at all: a secure context, which
 * is https or a loopback host.
 */
export declare function hintsReachable(url: URL): boolean;
/**
 * An `Accept-CH` or `Critical-CH` value without the UA hints, which are the
 * proxy's to handle per target origin. The rest - color scheme, DPR, viewport
 * width and the like - the browser goes on handling itself, for the proxy's
 * origin, as it always has.
 */
export declare function withoutUaHints(value: string): string;
/**
 * Record an origin's `Accept-CH`. A response that carries the header at all
 * REPLACES the origin's set, including with the empty set -- that is how an
 * origin stops being sent hints.
 */
export declare function acceptClientHints(url: URL, headers: ScramjetHeaders): void;
/**
 * A navigation of a top-level document: a popup's, or the emulated top-level
 * one, which the proxy serves into an iframe.
 */
export declare function isTopLevelNavigation(parsed: ScramjetFetchParsed): boolean;
/**
 * May this request carry HIGH-ENTROPY client hints at all?
 *
 * `Accept-CH` is not the only gate. Each hint is also governed by a permissions
 * policy whose default allowlist is `self`, so a hint reaches a cross-origin
 * destination only when the embedding document delegates it -- with `allow=` on
 * the iframe or a `Permissions-Policy` header. Nothing on rateyourmusic does.
 *
 * Without this the shim sent `Sec-CH-UA-Arch`, `-Bitness`, `-Model` and
 * `-Platform-Version` to challenges.cloudflare.com in a cross-origin iframe,
 * on the request for the challenge document itself, where an unmodified
 * browser sends none of them.
 *
 * And it made the shim RESTART. Chromium's `Critical-CH` throttle skips a hint
 * the policy does not allow rather than counting it missing
 * (`GetCriticalHintsMissingStatus`: `if (!IsClientHintAllowed(...)) continue;`),
 * so for a cross-origin frame every critical hint is not-allowed, nothing is
 * missing, and there is no restart. The shim counted them missing and asked for
 * the challenge document a SECOND time -- which the recorded journey has only
 * one response for, and which live means the challenge is issued twice.
 *
 * `$io` carries the origin that asked, so the default policy is expressible
 * here: same origin allowed, cross origin not - except for a top-level
 * navigation, whose document is the `self` its own policy allows, wherever
 * the link to it was.
 */
export declare function clientHintsAllowed(parsed: ScramjetFetchParsed): boolean;
/**
 * The hints this origin has asked for, if they are known yet.
 */
export declare function applyClientHints(headers: ScramjetHeaders, url: URL, allowed?: boolean): void;
/**
 * Does this response demand a hint the request did not carry?
 *
 * `Critical-CH` is the server saying "I cannot act on this request", so the
 * browser drops the response and sends the request again with the hints
 * named. Only those it also asks for in the same response's `Accept-CH`, and
 * only ones this browser has: asking again for anything else would get the
 * same answer. A top-level navigation is always allowed the hints, so the
 * permissions policy never has a say here.
 */
export declare function needsCriticalRestart(responseHeaders: ScramjetHeaders, requestHeaders: ScramjetHeaders): boolean;
