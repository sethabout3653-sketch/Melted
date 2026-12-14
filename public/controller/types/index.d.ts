import { RpcHelper } from "@mercuryworkshop/rpc";
import { type ProxyTransport } from "@mercuryworkshop/proxy-transports";
import { CookieJar, ScramjetFetchHandler, type CookieSyncOptions, type FetchHooks, type ScramjetConfig, type ScramjetContext, type ScramjetFlags, Plugin } from "@mercuryworkshop/scramjet";
import type { FrameInitHooks, SerializedCookieSyncEntry, Controllerbound, SWbound, FrameErrorHooks } from "./types";
export { versionInfo } from "./version";
export type Config = {
    prefix: string;
    scramjetPath: string;
    injectPath: string;
    wasmPath: string;
    virtualWasmPath: string;
    codec: Record<"encode" | "decode", (input: string) => string>;
};
export declare const config: Config;
export declare class ManagedPlugin extends Plugin {
    frame: Frame;
    dependencies: string[];
    constructor(name: string, dependencies: string[]);
    install(frame: Frame): void;
}
type ControllerInit = {
    serviceworker: ServiceWorker;
    transport: ProxyTransport;
    config?: Partial<Config>;
    scramjetConfig?: Partial<ScramjetConfig>;
};
type FrameOptions = {
    plugins?: ManagedPlugin[];
    /**
     * Overrides of the controller's flags for this frame, and for everything
     * loaded in it: its subframes and workers run with the same flags.
     */
    flags?: Partial<ScramjetFlags>;
};
export declare class Controller {
    init: ControllerInit;
    id: string;
    config: Config;
    scramjetConfig: ScramjetConfig;
    prefix: string;
    cookieJar: CookieJar;
    frames: Frame[];
    serviceWorkerController: ServiceWorker;
    private ready;
    private readyResolve;
    isReady: boolean;
    rpc: RpcHelper<Controllerbound, SWbound>;
    private port;
    transport: ProxyTransport;
    private cookieUpdatedAt;
    private cookieSyncPromise;
    private cookieSyncDirty;
    private cookieSyncChannel;
    private wasmAlreadyFetched;
    private wasmPayload;
    private onTabChannelMessage;
    private onCookieSyncMessage;
    private loadScramjetWasm;
    private methods;
    constructor(init: ControllerInit);
    private setupMessagePort;
    private applyCookieSyncEntries;
    propagateCookieSync(cookies: SerializedCookieSyncEntry[], options?: CookieSyncOptions): Promise<void>;
    private loadSavedCookies;
    persistCookies(): Promise<void>;
    setTransport(transport: ProxyTransport): void;
    createFrame(element?: HTMLIFrameElement, options?: FrameOptions): Frame;
    wait(): Promise<void>;
}
export declare class Frame {
    controller: Controller;
    element: HTMLIFrameElement;
    options: FrameOptions;
    id: string;
    prefix: string;
    /**
     * The controller's config with this frame's flags applied. A frame with its
     * own flags takes a copy when it is created.
     */
    scramjetConfig: ScramjetConfig;
    fetchHandler: ScramjetFetchHandler;
    hooks: {
        fetch: FetchHooks;
        init: FrameInitHooks;
        error: FrameErrorHooks;
    };
    get context(): ScramjetContext;
    plugins: ManagedPlugin[];
    constructor(controller: Controller, element: HTMLIFrameElement, options?: FrameOptions);
    getPlugin<T extends ManagedPlugin>(name: string): T;
    back(): void;
    forward(): void;
    reload(): void;
    go(url: string): void;
    /**
     * The real URL of the frame's document with `url`'s fragment, when `url`
     * is a fragment of that same document - or null.
     *
     * Going to `page#b` from `page#a` is a fragment navigation: it scrolls,
     * and fires `hashchange`, without reloading anything. The browser only
     * sees one when the frame's new URL equals its document's real URL but for
     * the fragment, and a rewritten URL does not - it lacks the query the
     * document was loaded with.
     */
    private sameDocument;
}
