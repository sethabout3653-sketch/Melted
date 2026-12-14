import type { ScramjetClient } from "./client";
/**
 * A name for the emulated top-level's frame when it has none, so that targets
 * below it can reach it - random, since a browser resolves a name to the first
 * frame in the embedder that has it, and two tabs must not share one.
 */
export declare function generatedFrameName(): string;
/** Whether `name` is one {@link generatedFrameName} made, which the page never set. */
export declare function isGeneratedFrameName(name: string): boolean;
export declare function getOwnPropertyDescriptorHandler(target: any, prop: any): PropertyDescriptor;
/**
 * https://html.spec.whatwg.org/multipage/nav-history-apis.html#window-open-steps
 *
 * Shared by `window.open` and the three-argument `document.open`, which is the
 * same operation reached under another name.
 *
 */
export declare function openWindowSteps(client: ScramjetClient, nativeOpen: (url?: string, target?: string, features?: string) => Window | null, url?: string, target?: string, features?: string): Window | null;
/** https://html.spec.whatwg.org/multipage/workers.html#dictdef-workeroptions */
export declare const readWorkerOptions: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly credentials: "RequestCredentials = \"same-origin\"";
    readonly name: "DOMString = \"\"";
    readonly type: "WorkerType = \"classic\"";
}>;
/** https://drafts.css-houdini.org/worklets/#dictdef-workletoptions */
export declare const readWorkletOptions: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly credentials: "RequestCredentials = \"same-origin\"";
}>;
/** https://html.spec.whatwg.org/multipage/server-sent-events.html#dictdef-eventsourceinit */
export declare const readEventSourceInit: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly withCredentials: "boolean = false";
}>;
/**
 * https://dom.spec.whatwg.org/#dictdef-addeventlisteneroptions
 *
 * `passive` has no default in the IDL. The browser computes one per event type,
 * so forcing `false` would change scrolling behaviour - it has to stay absent
 * when the page omitted it, which is what a member with no default does here.
 */
export declare const readAddEventListenerOptions: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly capture: "boolean = false";
    readonly once: "boolean = false";
    readonly passive: "boolean";
    readonly signal: "AbortSignal";
}>;
/** https://dom.spec.whatwg.org/#dictdef-eventlisteneroptions */
export declare const readEventListenerOptions: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly capture: "boolean = false";
}>;
/** https://cookiestore.spec.whatwg.org/#dictdef-cookiestoregetoptions */
export declare const readCookieStoreGetOptions: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly name: "USVString";
    readonly url: "USVString";
}>;
/** https://cookiestore.spec.whatwg.org/#dictdef-cookieinit */
export declare const readCookieInit: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly domain: "USVString? = null";
    readonly expires: "DOMHighResTimeStamp? = null";
    readonly name: "required USVString";
    readonly partitioned: "boolean = false";
    readonly path: "USVString = \"/\"";
    readonly sameSite: "CookieSameSite = \"strict\"";
    readonly value: "required USVString";
}>;
/** https://cookiestore.spec.whatwg.org/#dictdef-cookiestoredeleteoptions */
export declare const readCookieStoreDeleteOptions: (value: unknown) => import("./webidl").IDLDictionaryOf<Record<never, string> & {
    readonly domain: "USVString? = null";
    readonly name: "required USVString";
    readonly partitioned: "boolean = false";
    readonly path: "USVString = \"/\"";
}>;
