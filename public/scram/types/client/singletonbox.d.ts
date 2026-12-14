import { IncrementalHtmlRewriter } from "../shared";
import { ScramjetClient } from "./client";
import { SourceMaps } from "./shared/sourcemaps";
import { ScriptRealm } from "./shared/incumbency";
import { _WeakMap, _Map, _WeakSet } from "../shared/snapshot";
import { FakeWebSocketState } from "./shared/requests/WebSocket";
import { FakeWebSocketStreamState } from "./shared/requests/WebSocketStream";
import type { CspState } from "./csp";
export declare class SingletonBox {
    ownerclient: ScramjetClient;
    clients: ScramjetClient[];
    /**
     * Every client by its id, which is how a posted message names its sender -
     * see `shared/postmessage.ts` and `MessageEvent.source` in `shared/event.ts`.
     */
    clientIds: _Map<string, ScramjetClient>;
    cspStates: _WeakMap<ScramjetClient, CspState>;
    globals: _Map<Self, ScramjetClient>;
    documents: _Map<Document, ScramjetClient>;
    histories: _Map<History, ScramjetClient>;
    /**
     * The proxy URL each site URL has had in a document's history. A link
     * written on the entry URL (`/catalog#reviews`, parsed while there) is
     * built on the entry's proxy URL; pushing away and back has to land on
     * that same proxy URL, or following the link is no longer a fragment
     * navigation and the document reloads.
     */
    historyUrls: _WeakMap<ScramjetClient, _Map<string, string>>;
    objectPrototypes: _Map<object, ScramjetClient>;
    locations: _Map<Location, ScramjetClient>;
    functions: _Map<typeof Function, ScramjetClient>;
    writeRewriters: _WeakMap<Document, IncrementalHtmlRewriter>;
    taggedHeaders: _WeakSet<Headers>;
    taggedResponses: _WeakSet<Response>;
    /** Native policy option callbacks, shared across realms like the policies. */
    trustedTypeCallbacks: _WeakMap<object, Record<string, unknown>>;
    scopedOpfsRoots: _WeakSet<FileSystemHandle>;
    styleDeclarations: _WeakMap<CSSStyleDeclaration, CSSStyleDeclaration>;
    eventcallbacks: _WeakMap<EventTarget, _Map<string, _WeakMap<object, (...args: any) => any>>>;
    /**
     * The wrapper handed back in place of each element's `NamedNodeMap`, and the
     * element each map belongs to.
     *
     * `attributes` is `[SameObject]`, so `el.attributes === el.attributes` has to
     * hold and a fresh Proxy per read is a one-expression tell. The wrapper is
     * what hides scramjet's own attributes and surfaces the ones a rewrite rule
     * removed, which the native map knows nothing about.
     *
     * The owner is recorded because a `NamedNodeMap` has no back-reference to its
     * element, and `setNamedItem` has to reach the element to rewrite what it is
     * inserting - including on a map that is currently empty, where there is no
     * attribute to ask.
     *
     * Shared rather than per-client for the same reason `styleDeclarations` is:
     * [SameObject] is a property of the element, not of the realm reading it.
     */
    attributeMaps: _WeakMap<NamedNodeMap, NamedNodeMap>;
    attributeOwners: _WeakMap<NamedNodeMap, Element>;
    /** The reverse of `attributeMaps`: the real map behind each wrapper. */
    attributeMapTargets: _WeakMap<NamedNodeMap, NamedNodeMap>;
    /**
     * Each element's [[CryptographicNonce]] - what the `nonce` IDL attribute
     * answers with. Kept apart from the content attribute because the spec
     * does: writing `el.nonce` changes only the slot, and a page reading
     * `getAttribute("nonce")` afterwards sees the attribute it last wrote.
     * An element with no entry has never had either written by script, and
     * falls back to its (mirrored) content attribute.
     */
    nonces: _WeakMap<Element, string>;
    /**
     * A detached iframe per live one, carrying the page's `sandbox` value.
     *
     * The rewrite rule strips the real attribute - a sandboxed frame cannot
     * run the proxy - so `iframe.sandbox`, a token list over that attribute,
     * would read an empty list and write the live frame's sandbox. The
     * stand-in's own list is handed out instead: a real `DOMTokenList`, with
     * the engine's own `supports()`, indexing and serialization.
     */
    sandboxStandIns: _WeakMap<Element, Element>;
    /** The iframe each stand-in's token list belongs to. */
    sandboxLists: _WeakMap<DOMTokenList, Element>;
    /**
     * The link each handed-out `relList` belongs to. A write through one changes
     * `rel` without going through the attribute layer, and `rel` decides
     * whether the link's integrity is blanked (`shared/htmlRules`).
     */
    linkRelLists: _WeakMap<DOMTokenList, Element>;
    /**
     * The element each inline style declaration (and typed OM map) belongs to,
     * so that a write through CSSOM can bring the element's `style` mirror up
     * to date. Without it `el.style.color = "blue"` changes the attribute the
     * document holds and leaves `getAttribute("style")` answering with the
     * value before it.
     */
    inlineStyleOwners: _WeakMap<object, Element>;
    /**
     * The original text of every script and style element whose source scramjet
     * rewrote, and of every character data node inside one.
     *
     * A script's source also lives in an attribute (the HTML rewriter writes it
     * there, and it survives cloning and serialization), but a style's has
     * nowhere to go, and a text node's has to be tracked per node so that the
     * concatenation of an element's children can be rebuilt from its parts.
     *
     * Shared rather than per-client because a node reached from a second frame
     * has to report the same text it does in the first.
     */
    elementSources: _WeakMap<Element, string>;
    characterDataSources: _WeakMap<CharacterData, string>;
    /**
     * A stylesheet text node's last source and what it was rewritten to, so
     * that growing a `<style>` (a node per rule, or `appendData` onto one)
     * rewrites only what was added rather than the whole sheet each time.
     */
    styleTextRewrites: _WeakMap<CharacterData, [string, string]>;
    /**
     * The element each `SVGAnimatedString` handed out for an `href` belongs to.
     *
     * `SVGAnimatedString` carries no back-reference to its element or to the
     * attribute it reflects, and `svg.href.baseVal` has to answer with the URL
     * the page wrote rather than the rewritten one in the document. Recorded when
     * the element's `href` is read, which is the only way to reach the object;
     * `href` is [SameObject], so one entry answers for every later read.
     *
     * Keyed this way round rather than un-rewriting whatever string turns up: an
     * `SVGAnimatedString` is also `className` and `target`, and running a class
     * list through the URL un-rewriter is both wrong and loud.
     */
    svgHrefs: _WeakMap<SVGAnimatedString, Element>;
    wrappedEvents: _WeakMap<Event, Event>;
    standIns: _WeakMap<Event, Event>;
    standInViews: _WeakMap<Event, Record<string | symbol, () => any>>;
    trustedEvents: _WeakSet<Event>;
    eventhandlers: _WeakMap<object, (...args: any) => any>;
    unproxy: _WeakMap<object, any>;
    socketmap: _WeakMap<WebSocket, FakeWebSocketState>;
    socketstreammap: _WeakMap<WebSocketStream, FakeWebSocketStreamState>;
    ctors: Record<string, ((...args: any[]) => any)[]>;
    sourcemaps: SourceMaps;
    /** keyed by the private ID a rewritten script registers itself under */
    scriptrealms: Record<string, ScriptRealm>;
    /** `pst` mode's index into {@link scriptrealms}: script source hash -> registration ID */
    scripthashes: Record<string, string>;
    /**
     * `stamp` and `lazystamp` mode's incumbent: the realm of the innermost
     * rewritten call site on the stack.
     *
     * One slot for the whole client tree rather than one per realm, because a
     * call crosses realms and the question it answers - "whose script is
     * running" - is about the stack, not about any one global. Only the
     * innermost call can be the answer, so `callfn` overwrites this and never
     * puts it back: between calls it holds the realm that was last running,
     * which is the answer for a callback the host invoked with no script of
     * the page's on the stack.
     */
    incumbent: Self | null;
    /**
     * The backup incumbent settings object stack, innermost last. Shared for
     * the same reason {@link incumbent} is.
     * https://html.spec.whatwg.org/multipage/webappapis.html#backup-incumbent-settings-object-stack
     */
    backupincumbents: ScramjetClient[];
    /**
     * The members that read the incumbent, as installed - see `installBind`
     * in `shared/incumbency.ts`.
     */
    incumbentSinks: _WeakSet<object>;
    /**
     * The next id {@link registerClient} hands out.
     *
     * A count rather than a random draw: this box is the only place an id is
     * looked up, so unique within it is all an id has to be, and a count is
     * that by construction. A random one is not - `Math.random` and
     * `crypto.getRandomValues` keep their state per realm, an engine can be
     * made to start every realm from the same seed (V8's `--random-seed`),
     * and then every client draws the same id. A draw would also be taken out
     * of the page's own sequence.
     */
    private nextClientId;
    constructor(ownerclient: ScramjetClient);
    registerClient(client: ScramjetClient, global: Self): void;
    instanceof(obj: any, name: string): boolean;
}
