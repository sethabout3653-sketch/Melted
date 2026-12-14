import { ScramjetHeaders } from "../shared";
import { BareResponse } from "@mercuryworkshop/proxy-transports";
import { ScramjetFetchParsed } from ".";
export declare function normalizeContentType(parsed: ScramjetFetchParsed, headers: ScramjetHeaders): void;
export declare function isRedirect(response: BareResponse): boolean;
export declare function isDocument(parsed: ScramjetFetchParsed): boolean;
/** The policy a request falls back to when nothing sets one. */
export declare const DEFAULT_REFERRER_POLICY = "strict-origin-when-cross-origin";
/**
 * The Referer a request for `resource` sends when it comes from `source`
 * under `policy`, or "" for none.
 *
 * https://w3c.github.io/webappsec-referrer-policy/#determine-requests-referrer
 * with Chrome's reading of it: a downgrade is going from https to anything
 * that is not https, rather than to something not potentially trustworthy.
 */
export declare function createReferrerString(source: URL, resource: URL, policy: string | null | undefined): string;
