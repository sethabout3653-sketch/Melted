/**
 * The attribute layer.
 *
 * Scramjet rewrites content attributes: `src` on an image is a proxy URL in the
 * live DOM, `nonce` is gone entirely, `style` has been through the CSS
 * rewriter. None of that may be visible to the page, so every rewritten
 * attribute is *mirrored* - the value the page wrote is kept alongside it in
 * `scramjet-attr-<name>`, and every read answers out of the mirror.
 *
 * The rules are the same ones the HTML rewriter applies while parsing
 * (`shared/htmlRules.ts`, plus the event handler attributes), so an attribute
 * written by script ends up in exactly the state it would have been in had it
 * come down in the markup: one table, one write path, one read path, whichever
 * member the page reached for.
 *
 * Everything that touches an attribute goes through the client's
 * {@link AttributeLayer} - `dom/element.ts`'s `Element` members, `dom/attr.ts`
 * for `Attr` and `NamedNodeMap`, `dom/reflect.ts` for the reflected IDL
 * attributes, and the text layer for a script's source. Nothing reads
 * `scramjet-attr-` by hand.
 *
 * Known hole: a MutationObserver sees the document, not this layer. One
 * `setAttribute("src", ...)` is two records - the mirror's, under its
 * `scramjet-attr-` name, and the real attribute's - with rewritten values in
 * `oldValue`, and a stripped attribute's change shows up under the mirror's
 * name alone. Hiding them means wrapping every observer's callback and
 * `takeRecords` to filter and rename records, and to recover old values the
 * document never held.
 */
import type { ScramjetClient } from "./index";
import { SCRIPT_SOURCE_ATTRIBUTE } from "../shared/rewriters/html";
/**
 * Where a script element's original source is kept, in base64. The name is the
 * HTML rewriter's; both ends of the round trip have to agree on it.
 */
export { SCRIPT_SOURCE_ATTRIBUTE };
/** The HTML namespace, for the spec's "is in the HTML namespace" tests. */
export declare const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
/** The XLink namespace, which the legacy `xlink:href` lives in. */
export declare const XLINK_NAMESPACE = "http://www.w3.org/1999/xlink";
/** The part of a qualified name after its prefix, if it has one. */
export declare function localPart(qualifiedName: string): string;
/**
 * The name the rule table knows a namespaced attribute by, or null when no
 * rule can apply to it.
 *
 * The rules key on `xlink:href`, which is the spelling the HTML parser gives
 * the attribute. Through `setAttributeNS` the prefix is the page's to choose,
 * and `setAttributeNS(XLINK, "x:href", url)` is the same attribute - one the
 * browser fetches from - under a name no rule would otherwise match.
 *
 * Every other rule is for an attribute in the null namespace. `src` in some
 * page-chosen namespace is not the attribute an image loads from, and
 * rewriting it would put a proxy URL - and a mirror - where neither belongs.
 */
export declare function ruleAttributeName(namespace: string | null, qualifiedName: string): string | null;
/**
 * The "if namespace is the empty string, set it to null" step every `*NS`
 * member opens with, so that the rest can test for null alone.
 * https://dom.spec.whatwg.org/#validate-and-extract
 */
export declare function nullNamespace(namespace: string | null): string | null;
/** Whether `qualifiedName` names an attribute of scramjet's own. */
export declare function isInternalAttribute(qualifiedName: string): boolean;
/** The internal name mirroring `qualifiedName`. */
export declare function mirrorAttributeName(qualifiedName: string): string;
/**
 * The attribute `internalName` mirrors: `"scramjet-attr-src"` -> `"src"`.
 *
 * `""` for an internal attribute that mirrors nothing, and null for a name that
 * is not internal at all. The three cases are distinct - a caller walking the
 * attribute list surfaces the first, drops the second and passes the third
 * through.
 */
export declare function mirroredAttributeName(internalName: string): string | null;
/**
 * https://dom.spec.whatwg.org/#valid-attribute-local-name
 *
 * Checked here rather than left to the native because a rewritten attribute is
 * written mirror-first: handing an invalid name to the native would either name
 * the mirror in the message the page catches, or - worse - let the raw value
 * land under the real name before anything threw.
 */
export declare function isValidAttributeLocalName(name: string): boolean;
/** What a rule does to one attribute value; null means "remove the attribute". */
export type AttributeRewriter = (value: string) => string | null;
/**
 * The attribute primitives, bound to one client - `client.attributes`, built in
 * its constructor.
 *
 * Every member takes a *qualified* name, already run through {@link qualify}
 * by whoever accepted it from the page.
 */
export declare class AttributeLayer {
    private readonly client;
    /**
     * The document as it really is, mirrors and all. Only for a caller that
     * *means* the internal attribute - the script source, or a mirror it is
     * maintaining itself.
     */
    readonly raw: {
        get(element: Element, name: string): string | null;
        set(element: Element, name: string, value: string): void;
        remove(element: Element, name: string): void;
        has(element: Element, name: string): boolean;
    };
    /**
     * The page's own `Attr` for a stripped attribute it inserted as a node.
     *
     * A rule that strips an attribute leaves only its mirror in the document,
     * so the node the page handed to `setAttributeNode` can never really be
     * attached - and the page expects `ownerElement` and `getAttributeNode` to
     * go on answering with it. It is recorded here instead, and every member
     * that would answer with the mirror's node answers with it. Keyed by
     * element, then by name; the reverse map is for `ownerElement`.
     */
    private readonly standIns;
    private readonly standInOwners;
    constructor(client: ScramjetClient);
    /** `element`'s local name, case-preserved - the rules key on it. */
    localName(element: Element): string;
    /** Whether `element` is an HTML element in an HTML document. */
    isHtml(element: Element): boolean;
    /**
     * Step 2 of the spec's attribute algorithms: the lowercasing is conditional.
     * An SVG or MathML element keeps `viewBox` as `viewBox`, and folding it
     * writes a different, meaningless attribute.
     */
    qualify(element: Element, qualifiedName: string): string;
    /** The value the page should see, or null when the attribute is absent. */
    get(element: Element, qualifiedName: string): string | null;
    /** Whether the page should see the attribute at all. */
    has(element: Element, qualifiedName: string): boolean;
    /** The rule for this attribute on this element, or null if it isn't rewritten. */
    rewriter(element: Element, qualifiedName: string): AttributeRewriter | null;
    /** {@link rewriter}, for an attribute identified by namespace too. */
    rewriterNS(element: Element, namespace: string | null, qualifiedName: string): AttributeRewriter | null;
    /**
     * The attribute change steps scramjet keeps for itself, run after every
     * write or removal that did not go through {@link set} or {@link remove}
     * (both of which run it themselves). `value` is the page's value, or null
     * for a removal.
     */
    changed(element: Element, qualifiedName: string, value: string | null): void;
    /** Write `value`, rewriting it and recording the mirror if a rule applies. */
    set(element: Element, qualifiedName: string, value: string): void;
    /** Remove the attribute and its mirror together. */
    remove(element: Element, qualifiedName: string): void;
    /**
     * Remove the stripped attribute `name`, which only its mirror represents,
     * and hand back the node the page should get for it: its own `Attr` if it
     * inserted one, the mirror's node - renamed by `dom/attr.ts` - otherwise.
     */
    removeStripped(element: Element, name: string): Attr | null;
    /** The page's `Attr` standing in for the stripped attribute `name`, or null. */
    standIn(element: Element, name: string): Attr | null;
    /** Detach a stand-in, which goes back to answering with its own value. */
    private release;
    /** The node the page should see in place of `attr`, a node of the document's. */
    face(element: Element, attr: Attr): Attr;
    /**
     * `attributeChangedCallback` for a change to a stripped attribute, which
     * the document never sees - so the browser never enqueues the reaction.
     * Run synchronously, which is where the native reaction runs for a call
     * from script.
     *
     * The observed list and the callback are read off the definition now,
     * rather than captured by `define` the way the spec has it: reading them
     * at `define` would mean reading them a second time. Only an autonomous
     * custom element is recognized; a customized built-in's `is` value is not
     * readable from here.
     *
     * https://html.spec.whatwg.org/multipage/custom-elements.html#concept-custom-element-reaction
     */
    private reactStripped;
    /** The qualified names the page should see, in the document's order. */
    names(element: Element): string[];
    /**
     * The `Attr` nodes the page should see, in the document's order - what
     * {@link names} lists, as nodes. Not looked up by name: two attributes in
     * different namespaces can share a qualified name, and a lookup would find
     * the first one for both.
     */
    nodes(element: Element): Attr[];
    /**
     * The page's value for `attr`, out of its element's mirror, or null when it
     * has none.
     *
     * The mirror is keyed on the qualified name, and it belongs to the
     * attribute a lookup by that name finds - the first one holding it. A
     * later attribute that happens to share the name, in another namespace,
     * has a value of its own.
     */
    mirrorOf(element: Element, attr: Attr): string | null;
    /**
     * The qualified name `element` holds `attr` under, which is what its
     * mirror is keyed on.
     *
     * Usually the node's own name. But Blink replaces an attribute with the
     * same namespace and local name in place and keeps the old qualified name:
     * `p:href` set over `xlink:href` is listed, looked up and serialized as
     * `xlink:href`, while the node goes on calling itself `p:href`.
     */
    heldName(element: Element, attr: Attr): string;
    /** The `Attr` node the page should see for `qualifiedName`, or null. */
    node(element: Element, qualifiedName: string): Attr | null;
    /**
     * The mirror node standing in for a stripped attribute named `localName`,
     * for a namespace-less `*NS` lookup the native could not answer. Only when
     * nothing in the document holds that qualified name: a namespaced
     * `xlink:href` is not in the null namespace, and its mirror must not make
     * it look as though it were.
     */
    strippedNode(element: Element, localName: string): Attr | null;
    /**
     * Hand a node that has just left its element the page's value back.
     *
     * Detached, an `Attr` answers with what it holds, which for a rewritten
     * attribute is the proxy's value - so the mirror it was answering out of
     * a moment ago is written into it. `mirror` is read before the removal.
     */
    detached(attr: Attr | null, mirror: string | null): void;
    /**
     * The element an `Attr` node belongs to, or null when it is detached - as
     * the page sees it, so a stand-in belongs to the element it stands in on.
     */
    owner(attr: Attr): Element | null;
    /** The element the document really has `attr` on. */
    nativeOwner(attr: Attr): Element | null;
    /** An `Attr`'s qualified name, as the document holds it. */
    attrName(attr: Attr): string;
    /** An `Attr`'s value, as the document holds it. */
    attrValue(attr: Attr): string;
    /** An `Attr`'s namespace. */
    attrNamespace(attr: Attr): string | null;
    /** Write an `Attr`'s value without going through its element. */
    setAttrValue(attr: Attr, value: string): void;
    /**
     * The value an `Attr` should report to the page, which is its element's
     * mirror when it has one. What `Attr.value` answers, and `nodeValue` and
     * `textContent` when the node is an attribute.
     */
    visibleValue(attr: Attr): string;
    /** The write half of {@link visibleValue}, so a rule sees the value first. */
    setVisibleValue(attr: Attr, value: string): void;
    /**
     * {@link insertNode} for an attribute its rule strips. It never lands in
     * the document - inserting it only to take it out again would be two
     * mutations a MutationObserver or a custom element would see - so its
     * mirror is written, and the node itself becomes the stand-in the page's
     * lookups answer with. The node it replaces is the previous stand-in, if
     * the page inserted one.
     */
    private insertStripped;
    /**
     * `setAttributeNode` and `setAttributeNodeNS`, which `NamedNodeMap`'s
     * `setNamedItem` and `setNamedItemNS` are the same operation as.
     *
     * The rewriting happens *before* the node is inserted: for `src` on a
     * connected element the browser starts fetching the moment the attribute
     * lands, so fixing the value up afterwards would be one request to the real
     * origin every time.
     */
    insertNode(element: Element, attr: Attr, namespaced: boolean): Attr | null;
}
