import { BareCompatibleClient, ProxyTransport, RawHeaders } from "@mercuryworkshop/proxy-transports";
import { LifecycleHooks } from "./events";
import { RewriteUrlOptions, type URLMeta } from "../shared/rewriters/url";
import { BooleanFlag, HtmlRewriterHooks, ScramjetContext, ScramjetHeaders } from "../shared";
import { SingletonBox } from "./singletonbox";
import { AttributeLayer } from "./attributes";
import { TextLayer } from "./text";
import { ScramjetConfig } from "../types";
import { type CookieSyncEntry, type CookieSyncOptions } from "../fetch";
import { AnyFunction } from "../types";
import { _URL, Reflect_apply, Reflect_construct } from "../shared/snapshot";
import { NativeErrors } from "./nativeerror";
type IfEquals<T, U, Y = unknown, N = never> = (<G>() => G extends T ? 1 : 2) extends <G>() => G extends U ? 1 : 2 ? Y : N;
type Traverse<O extends Record<any, any>, P extends string> = P extends `${infer K}.${infer R}` ? Traverse<O[K], R> : O[P];
type GlobalTraverse<P extends string> = Traverse<GlobalThis & Record<string, any>, P>;
type ProxyApplyThis<T extends string> = unknown extends ThisParameterType<Extract<GlobalTraverse<T>, AnyFunction>> ? T extends `${infer ClassName}.prototype.${string}` ? GlobalTraverse<ClassName> extends {
    prototype: infer Proto;
} ? Proto : unknown : unknown : ThisParameterType<Extract<GlobalTraverse<T>, AnyFunction>>;
export type ScramjetClientInit = {
    context: ScramjetContext;
    transport: ProxyTransport;
    sendSetCookie: (cookies: CookieSyncEntry[], options?: CookieSyncOptions) => Promise<void>;
    shouldBlockMessageEvent?: (ev: MessageEvent) => boolean;
    hookSubcontext: (self: Self, frame?: HTMLIFrameElement) => ScramjetClient;
    initHeaders: RawHeaders;
    /** document.referrer, for a document the proxy served. */
    referrer?: string;
};
export type ProxyCtx<T extends string = string, U extends "construct" | "apply" = "apply"> = {
    /**
     * The native member, as the engine had it - past every other layer and
     * past `Intercept`'s implementation. For the layer that needs the real
     * thing; {@link next} is the member as the layers under this one see it.
     */
    fn: GlobalTraverse<T>;
    /**
     * Run the rest of the chain under this layer - the next wrapper inward,
     * then `Intercept`'s implementation, then the native - with a receiver and
     * arguments of the handler's choosing. Unlike {@link call} it leaves
     * `ctx.this` / `ctx.args` alone and does not decide the return value, so
     * it can run more than once, or not be the answer.
     */
    next: IfEquals<U, "construct", (args: ConstructorParameters<GlobalTraverse<T>>, newTarget?: any) => InstanceType<GlobalTraverse<T>>, (that: ProxyApplyThis<T>, args: Parameters<GlobalTraverse<T>>) => ReturnType<GlobalTraverse<T>>>;
    this: IfEquals<U, "construct", null, ProxyApplyThis<T>>;
    args: IfEquals<U, "construct", ConstructorParameters<GlobalTraverse<T>>, Parameters<GlobalTraverse<T>>>;
    newTarget: IfEquals<U, "construct", GlobalTraverse<T>, null>;
    return: (r: IfEquals<U, "construct", InstanceType<GlobalTraverse<T>>, ReturnType<GlobalTraverse<T>>>) => void;
    call: () => IfEquals<U, "construct", InstanceType<GlobalTraverse<T>>, ReturnType<GlobalTraverse<T>>>;
};
export type Proxy<T extends string = string> = {
    construct?(ctx: ProxyCtx<T, "construct">): any;
    apply?(ctx: ProxyCtx<T, "apply">): any;
};
export type TrapCtx<T extends string> = {
    this: any;
    get: () => GlobalTraverse<T>;
    set: (v: GlobalTraverse<T>) => void;
};
export type Trap<T extends string> = {
    get?: (ctx: TrapCtx<T>) => GlobalTraverse<T>;
    set?: (ctx: TrapCtx<T>, v: GlobalTraverse<T>) => void;
};
/**
 * The pair of call helpers every crossing into or out of an interceptor goes
 * through. See {@link ScramjetClient.trampoline}.
 */
export type Trampoline = {
    apply: typeof Reflect_apply;
    construct: typeof Reflect_construct;
};
export type ScramjetModule = {
    enabled: (client: ScramjetClient, self: GlobalThis) => boolean | undefined;
    disabled: (client: ScramjetClient, self: GlobalThis) => void | undefined;
    order: number | undefined;
    default: (client: ScramjetClient, self: GlobalThis) => void;
};
/**
 * Stands in for the global scope's own interface in an interceptor's heritage.
 *
 * A global member like `fetch` belongs to `Window` in a document and to
 * `WorkerGlobalScope` in a worker, and neither name exists in the other realm —
 * so naming either one directly is a ReferenceError half the time, and picking
 * between them means feature-detecting at class-evaluation time. Extend this
 * instead: it exists everywhere, and `Intercept` resolves it to the global
 * object itself, which is where both engines actually keep those members.
 *
 * Typed as `typeof Window` so members still check against lib.dom.
 *
 * `super.x` does not work in one of these, in two independent ways, so reach
 * the native through `new client.native.window(this)` instead:
 *
 *   - Its members have to be `static` (see `Intercept`: a global has no
 *     `.prototype` for the instance half to be written to), and `super` in a
 *     static resolves against the base's *static* side. That is
 *     `typeof Window`, which carries `prototype` and a construct signature and
 *     none of Window's IDL members - so `super.origin` is a type error.
 *     `Document.parseHTMLUnsafe` reads fine as `super.parseHTMLUnsafe` because
 *     it genuinely is a static in lib.dom; nothing on the global is.
 *   - `Intercept` builds the fake `super` object from the global's *own*
 *     descriptors only. WebIDL puts a [Global] interface's members on the
 *     global object itself, and Blink does that for a window - but a worker's
 *     go on `WorkerGlobalScope.prototype`, which is not walked. So in a worker
 *     `super.x` is `undefined` and silently does nothing, which is the worse
 *     of the two failures.
 *
 * `client.native.window` has neither problem: `saveNatives` builds it by
 * walking the whole prototype chain, and passing `this` keeps the receiver the
 * page used, so the native's own brand check still runs.
 */
export declare const GlobalScope: typeof Window;
export declare class ScramjetClient {
    global: GlobalThis;
    init: ScramjetClientInit;
    locationProxy: any;
    indirectEval: any;
    private readonly creatorOrigin;
    /** the creator's {@link originKey}, for a document that inherits it */
    private readonly creatorOriginKey;
    /**
     * The document that created this one - see {@link captureCreator} - for
     * its base URL, which an about:blank or srcdoc document resolves against
     * in place of its own URL.
     */
    private readonly creator;
    /** whether this document's frame sandbox forces it into an opaque origin */
    private readonly sandboxedOrigin;
    serviceWorker: ServiceWorkerContainer;
    bare: BareCompatibleClient;
    /** builds errors a page cannot tell from the browser's own */
    errors: NativeErrors;
    wrapfn: (i: any, ...args: any) => any;
    meta: URLMeta;
    box: SingletonBox;
    /** The attribute layer: every attribute read and write goes through it. */
    attributes: AttributeLayer;
    /** The text layer: a script's and a style's source, and the text around them. */
    text: TextLayer;
    context: ScramjetContext;
    initHeaders: ScramjetHeaders;
    /**
     * document.referrer as the proxy worked it out when it served the
     * document. Unset for one it never served (an initial about:blank, a
     * srcdoc, a worker), whose referrer the browser keeps.
     */
    documentReferrer?: string;
    /** Assigned by {@link SingletonBox.registerClient}. */
    id: string;
    /** The members patched in this realm, keyed on the object that owns them. */
    private slots;
    /** The same slots, keyed on the native function a method slot replaced. */
    private slotsByNative;
    /** Set once `hook` has installed every module; `Intercept` is closed after. */
    private hooked;
    hooks: {
        rewriter: {
            html: import("../Tap").TapInstance<HtmlRewriterHooks>;
        };
        lifecycle: import("../Tap").TapInstance<LifecycleHooks>;
    };
    native: any;
    private nativeClasses;
    nativeStore: Map<string, Record<string, PropertyDescriptor>>;
    /**
     * Both tables below are null-prototype, and not for tidiness. Each walk
     * ends at `Object.prototype`, whose descriptor map carries an enumerable
     * `__proto__` entry, and `Object_assign` copies with [[Set]] - so on an
     * ordinary object that last step ran `Object.prototype.__proto__`'s
     * *setter* and reparented the table to the descriptor object instead of
     * storing a key on it. Two things followed: every entry silently lost its
     * `__proto__` descriptor, and the table then inherited `get`, `set`,
     * `enumerable` and `configurable` from that descriptor object - so a
     * `client.native.X(o).get` for an interface with no own `get` answered
     * `undefined` where it owes a "No native method" throw. With no prototype
     * there is no setter to find and the key is defined outright.
     */
    saveNatives(): void;
    constructor(global: GlobalThis, init: ScramjetClientInit);
    /** Apply document injection init when a client was already installed (e.g. early contentWindow). */
    syncDocumentInit(init: {
        initHeaders: RawHeaders;
        referrer?: string;
        cookies?: string;
    }): void;
    hook(): void;
    /**
     * `addEventListener` / `removeEventListener` as the page sees them *after*
     * hooking - `shared/event.ts`'s interceptors, not the natives.
     *
     * For a listener scramjet registers on the page's behalf, like the one
     * behind a faked `on*` handler (see `EventHandlerSlot`). Going through the
     * interceptor is the point: that is what hands it the same stand-in event
     * the page's own listeners get. Captured once in `hook`, because reading it
     * off `EventTarget.prototype` at the time would find whatever the page has
     * put there since.
     */
    listenerMethods: {
        add: AnyFunction;
        remove: AnyFunction;
    } | null;
    /**
     * Dispatch `event` at `target` on the platform's behalf.
     *
     * For an event the browser would have fired but cannot, because scramjet
     * fakes the object that fires it - a WebSocket's `open`, `message`,
     * `close` and `error`. Anything dispatched from script reads back
     * `isTrusted === false`, and `isTrusted` is [LegacyUnforgeable], so the
     * event is marked in `box.trustedEvents` instead and `shared/event.ts`
     * answers `true` for it on the stand-in its listeners get.
     *
     * Through the saved native rather than `target.dispatchEvent`: that is a
     * prototype lookup the page can redirect, and it would then be handed every
     * event scramjet fires.
     */
    dispatchEvent(target: EventTarget, event: Event): boolean;
    get url(): _URL;
    set url(url: _URL | string);
    /**
     * https://html.spec.whatwg.org/multipage/urls-and-fetching.html#document-base-url -
     * the first base element with an href, in tree order, that sets
     * `document`'s base URL.
     */
    baseElement(document: Document): Element | null;
    /**
     * https://html.spec.whatwg.org/multipage/urls-and-fetching.html#fallback-base-url
     *
     * The document's URL - except for an about:blank or srcdoc document, which
     * has no URL worth resolving against and takes its creator's base URL
     * instead. So `#x` in a frame the page made with `createElement` is the
     * *parent's* URL with that fragment, as it is natively.
     *
     * The spec keeps a copy of an about:blank document's creator's base URL
     * from when it was created; this reads it now, which only differs once the
     * creator has changed its own base since.
     */
    fallbackBaseUrl(): _URL;
    /**
     * The security origin of this client
     *
     * Since client.url.origin is null for about:blank/srcdoc, this value MUST be used when using it as a security or scope check
     *
     * Null when there was no creator to inherit from - in practice a creator
     * outside the sandbox: the embedder's own page, or another proxy's frame.
     *
     * That null is a definite answer, not a missing one. The document has an
     * origin; it is just not one of the origins scramjet models, so it is not
     * equal to any site's. A security comparison must therefore *reject* on it
     * rather than fall through - see `dom/history.ts` and `dom/open.ts` - and
     * anything keying state on it needs a bucket of its own, which is what
     * {@link scopeOrigin} hands out.
     */
    get siteOrigin(): string | null;
    /**
     * The origin to key per-site state on: storage areas, database and cache
     * names, channel names.
     *
     * A null {@link siteOrigin} is not an unknown origin, it is a definite one
     * that is not any proxied site's - so the answer here is a string unique to
     * this document, not a shared stand-in. Keying those documents on one
     * literal "null" would join namespaces that have nothing to do with each
     * other, which is the whole bug this exists to avoid, one level down.
     *
     * Unique per client, so it does not survive a reload. That is the right
     * shape for the case it covers: a browser gives an opaque origin no
     * persistent storage at all and throws on `localStorage`, so an ephemeral
     * bucket is closer than either a shared one or an exception.
     *
     * Never use this for a security comparison - it is deliberately unequal to
     * everything, including itself across a reload. Use {@link siteOrigin} and
     * reject on null, the way `dom/history.ts` and `dom/open.ts` do.
     */
    get scopeOrigin(): string;
    /**
     * The stand-in {@link scopeOrigin} uses for a document with no site origin.
     */
    private readonly opaqueScope;
    get scopeUrl(): _URL;
    /**
     * The origin of the document that created this one, or null if there is
     * none to ask.
     *
     * Read once, in the constructor, and never again. A document's origin is
     * fixed when the document is created; the references that lead back to its
     * creator are not. `opener` is a settable attribute, so a page that can
     * reach a window could otherwise hand it another site's origin, and either
     * relationship can be navigated out from under us afterwards. Deriving the
     * answer at read time would therefore be both forgeable and
     * time-dependent.
     *
     * Here it is neither: every path that installs a client - `hookSubcontext`
     * from the window-open steps, or from the `contentWindow` trap - runs
     * before the new window's reference has been handed back to the page and
     * before a single script in the new document has run.
     *
     * https://html.spec.whatwg.org/multipage/document-sequences.html#creating-a-new-browsing-context
     */
    private captureCreator;
    /**
     * Whether the frame this document was loaded into is sandboxed without
     * `allow-same-origin`, which gives the document an opaque origin whatever
     * its URL says.
     *
     * The rewrite rule strips the real attribute - a sandboxed frame cannot run
     * the proxy - so the browser never gives the document the origin it is
     * owed, and the page's value has to be read back off the mirror. Read once,
     * like the creator: the flags are fixed when the document is created.
     *
     * https://html.spec.whatwg.org/multipage/browsers.html#sandboxed-origin-browsing-context-flag
     */
    private captureSandboxedOrigin;
    /**
     * `"Element.prototype.innerHTML"` as the object that owns the last name
     * and that name, walked from this client's global. Null when a step along
     * the way is missing from this realm.
     */
    private resolvePath;
    /**
     * This document's origin as `postMessage` compares it: the serialized
     * origin for a tuple origin, or for an opaque one a key unique to it -
     * shared only with the documents that inherit it. Compare these for
     * equality, and never show one to a page; {@link serializeOriginKey} is
     * what `MessageEvent.origin` says.
     *
     * Unlike {@link siteOrigin} it can say *opaque*: a sandboxed frame, a
     * `data:` document, and an about:blank with no creator scramjet knows each
     * get an origin equal to nothing but itself, not a shared "null" that would
     * match every other opaque document.
     *
     * https://html.spec.whatwg.org/multipage/browsers.html#concept-origin
     */
    get originKey(): string;
    /**
     * Wrap a method or constructor, named from this client's global.
     *
     * Goes outside whatever already wraps the member - and outside
     * `Intercept`'s implementation of it, if it has one, whose argument
     * conversion has then already run by the time the handler sees `ctx.args`.
     */
    Proxy<T extends string>(name: T | readonly T[], handler: Proxy<T>): void;
    /**
     * A named `apply`/`construct` pair for one intercepted member.
     *
     * With `debugTrampolines` off these are `Reflect.apply` and
     * `Reflect.construct`, which add no frame and cost nothing. With it on they
     * are built by `Function` in the page's own realm behind a
     * `//# sourceURL`, so a stack trace names the member it passed through
     * instead of showing an anonymous frame inside the client bundle.
     *
     * Every crossing goes through the pair - into the interceptor body and back
     * out to the native - so a member reads the same in a trace whether `Proxy`,
     * `Trap` or `Intercept` installed it, and an interceptor that returns early
     * is as visible as one that calls through.
     *
     * One `Function` evaluation per member, which with the flag on is every
     * member `Intercept` installs. That is the price of the flag.
     */
    private trampoline;
    /**
     * The slot for `key` as reached from `target`, made on the first patch to
     * reach it.
     *
     * Null - loudly for a member that cannot be replaced, silently for one this
     * engine does not have - when there is nothing to patch. Adding a member
     * that isn't there advertises the patch rather than hiding it.
     */
    private slotFor;
    private registerSite;
    /**
     * Put a slot's objects where the native was, at every site.
     *
     * The single place `Proxy`, `Trap` and `Intercept` all install through, so
     * that a page cannot tell from the *shape* of a member which of the three
     * touched it - or that any of them did:
     *
     *   - onto whichever object owns the member, never as a shadow on the
     *     object the call site happened to name
     *   - defined over the top, never `delete`d first, because `delete` moves
     *     the key to the end of the owner's key order and that ordering is
     *     observable through `Object.getOwnPropertyNames`
     *   - carrying the native's own enumerable / configurable / writable rather
     *     than a guess at them
     *
     * Run again on every change. The objects themselves are made once, so this
     * only ever changes the descriptor's shape - a data property becoming an
     * accessor when a trap is put over it - and which halves are ours.
     */
    private render;
    /** What the page sees for a method or constructor slot. */
    private callableFor;
    /** One half of an accessor slot, as a proxy over the native half. */
    private accessorHalf;
    /** One half of a data slot a trap has turned into an accessor. */
    private dataHalf;
    private dispatchApply;
    /** Layer `i` of a method slot, counting inward from the outermost. */
    private applyLayer;
    private dispatchConstruct;
    private constructLayer;
    private dispatchGet;
    private getLayer;
    private dispatchSet;
    private setLayer;
    /** The context trap `i` runs with: one per access, so a re-entrant one keeps its own `this`. */
    private trapCtx;
    /**
     * Wrap the method or constructor `prop` reached from `target`.
     *
     * `target` only says where the lookup starts: the member is patched on
     * whichever object in its prototype chain owns it, so this wraps it for
     * every object that inherits it, never for `target` alone.
     */
    RawProxy(target: any, prop: string, handler: Proxy<any>, debugname?: string): void;
    /** Wrap an attribute, named from this client's global. See `RawTrap`. */
    Trap<T extends string>(name: T | readonly T[], descriptor: Trap<T>): void;
    /**
     * Wrap the attribute `prop` reached from `target`, outside whatever already
     * wraps it. Found and patched the way `RawProxy` finds and patches.
     */
    RawTrap(target: any, prop: string, descriptor: Trap<any>, debugname?: string): void;
    /**
     * `checkReceiver` must synchronously invoke a side-effect-free native getter
     * or method on the receiver, throwing for an invalid receiver. Web IDL checks
     * the receiver before converting arguments, and conversion runs page code, so
     * an instance member with IDL arguments wants one. For example, Headers can
     * use the saved `has` method with a fixed valid name; Blob can use its saved
     * `size` getter. Merely constructing a `client.native` wrapper does not check
     * anything.
     *
     * Wanted, not required: omitting it leaves the ordering imprecise rather than
     * refusing the declaration, because a promise-only interface has no member
     * that can satisfy the contract and the interfaces that do are better off
     * installed. See #117.
     */
    Intercept(handler: any, checkReceiver?: (receiver: any) => void): void;
    rewriteUrl(url: string | URL, options?: RewriteUrlOptions): string;
    unrewriteUrl(url: string | URL): string;
    /**
     * This window's parent, as far as scramjet can see it: `"top"` for a
     * top-level window, `"unreachable"` for a parent in another origin (an
     * opaque sandboxed frame's), `"foreign"` for one scramjet does not control
     * - the embedder - and otherwise the parent's client.
     */
    parentFrame(): ScramjetClient | "top" | "unreachable" | "foreign";
    /** The topmost scramjet-controlled window this one is inside, or itself. */
    topmostClient(): ScramjetClient;
    /**
     * Whether this window is the emulated top-level: the site's top document,
     * really a frame in an embedder scramjet does not control - a
     * `ScramjetFrame`, or a tab in the browser UI.
     */
    get isEmulatedTop(): boolean;
    /**
     * The real name of this window, which a target has to say to reach it -
     * one scramjet makes up when it has none. The page never sees that one
     * (see `dom/name.ts`), and the page's own name replaces it when it sets one.
     */
    frameName(): string;
    flagEnabled(flag: BooleanFlag): boolean;
    get config(): ScramjetConfig;
    relevantClient(obj: any): ScramjetClient;
    relevantPromise<T>(relevantObject: any, callback: () => Promise<T>): Promise<T>;
}
export {};
