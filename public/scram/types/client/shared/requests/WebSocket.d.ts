import { type BareCompatibleWebSocket, type RawHeaders } from "@mercuryworkshop/proxy-transports";
import { ScramjetClient } from "../../index";
import { _URL } from "../../../shared/snapshot";
import { EventHandlerSlot } from "../../eventhandler";
export declare const WEBSOCKET_CONNECTING = 0;
export declare const WEBSOCKET_OPEN = 1;
export declare const WEBSOCKET_CLOSING = 2;
export declare const WEBSOCKET_CLOSED = 3;
/** https://websockets.spec.whatwg.org/#closeWebSocket - the abnormal-closure code */
export declare const CLOSE_ABNORMAL = 1006;
/** RFC 6455 7.4.1: the close frame carried no status code */
export declare const CLOSE_NO_STATUS = 1005;
/**
 * The code and reason a closed connection reports.
 *
 * Some transports (libcurl's among them) report every close with no code at
 * all, which reaches here as 0 - a value no close frame can carry. If the page
 * started the closing handshake, the server echoes its code back, so that is
 * the best answer; otherwise the frame is as good as statusless.
 */
export declare function reportedClose(code: number, reason: string, sent: {
    code: number;
    reason: string;
} | null): {
    code: number;
    reason: string;
};
/** The length of `reason` as it travels in the close frame: UTF-8 bytes. */
export declare const utf8Length: (reason: string) => number;
/**
 * https://websockets.spec.whatwg.org/#dom-websocket-close steps 1 and 2, shared
 * with `WebSocketStream`'s close, which runs the same validation.
 */
export declare function validateClose(client: ScramjetClient, iface: "WebSocket" | "WebSocketStream", code: number | undefined, reason: string | undefined): void;
/**
 * https://websockets.spec.whatwg.org/#dom-websocket-websocket steps 1-6, shared
 * with `WebSocketStream`, whose constructor runs the same ones.
 *
 * Resolved against the document, `http(s):` mapped onto `ws(s):`, and every
 * failure a SyntaxError at construction - handing the transport anything else
 * made its own `new URL()` throw inside an async function nobody awaits, and
 * the socket then never opened, errored or closed.
 */
export declare function parseWebSocketUrl(client: ScramjetClient, iface: "WebSocket" | "WebSocketStream", url: string): _URL;
/**
 * https://websockets.spec.whatwg.org/#dom-websocket-websocket steps 7-8, shared
 * with `WebSocketStream`: every protocol offered is a token, and none twice.
 */
export declare function validateProtocols(client: ScramjetClient, iface: "WebSocket" | "WebSocketStream", protocols: readonly string[]): void;
/**
 * The handshake's request headers.
 *
 * `Origin` is the document's security origin - `siteOrigin`, serialized as
 * `"null"` when it is opaque. Not `scopeOrigin`: that is a storage key, and for
 * an opaque document it is a random `about-opaque://` string no browser would
 * ever send.
 *
 * `Cookie` is the *target's* cookies, the ones a browser would attach to a
 * request to that URL, filtered by SameSite the way a cross-site subresource
 * is. Reading the page's own cookies instead sent every one of them, HttpOnly
 * included, to whatever host the page opened a socket to.
 */
export declare function webSocketHeaders(client: ScramjetClient, self: Self, url: _URL): RawHeaders;
/**
 * The socket's task queue.
 *
 * Everything the transport reports reaches the page in the order it arrived,
 * but not everything is ready at once: a binary message that has to become an
 * ArrayBuffer is a `blob.arrayBuffer()` away. Dispatching each one as soon as
 * it was ready let a text frame overtake the Blob frame sent before it, and a
 * close overtake both. So every step takes its place when it arrives and runs
 * only once everything ahead of it has.
 *
 * A linked list rather than an array: `push` and `shift` would be lookups on
 * the page's `Array.prototype`.
 */
export declare class OrderedSteps {
    private head;
    private tail;
    private draining;
    /** Queue a step that can run as soon as its turn comes. */
    push(run: () => void): void;
    /**
     * Hold a place for a step that is not ready yet. Call what comes back with
     * the step once it is; everything queued behind it waits until then.
     */
    reserve(): (run: () => void) => void;
    private append;
    private drain;
}
export type FakeWebSocketState = {
    protocol: string;
    extensions: string;
    url: string;
    binaryType: BinaryType;
    barews: BareCompatibleWebSocket;
    /**
     * https://websockets.spec.whatwg.org/#dom-websocket-readystate
     *
     * Kept here rather than read off the transport, which only ever holds
     * CONNECTING, OPEN or CLOSED: it has no CLOSING, so after `close()` it went
     * on answering OPEN, and a second `close()` or a `send()` went through to a
     * socket the page had already closed.
     */
    readyState: number;
    /**
     * `close()` ran during CONNECTING, which fails the connection. The page
     * has already been told so; the transport, which cannot be stopped mid
     * handshake, is closed the moment it opens and heard from no more.
     */
    failed: boolean;
    /** The close frame the page sent, if it started the closing handshake. */
    sentClose: {
        code: number;
        reason: string;
    } | null;
    /** Report the failure `failed` records, from a task of its own. */
    fail: () => void;
    steps: OrderedSteps;
    /**
     * What the page sends, in the order it sent it. The transport sends a
     * Blob only once it has read it, so a `send()` after one overtook it;
     * reading it here and holding everything behind it keeps the order the
     * spec promises.
     */
    outgoing: OrderedSteps;
    handlers: Record<"open" | "message" | "close" | "error", EventHandlerSlot>;
};
export default function (client: ScramjetClient, self: Self): void;
