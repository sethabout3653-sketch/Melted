/**
 * The text layer: text, and the source of a script or style element.
 *
 * A script element's children are its program and a style element's are its
 * stylesheet, so both go through a rewriter on the way in and have to come back
 * out unrewritten. Everything else in the tree is text like any other.
 *
 * The model is one string per element - its "child text content", the
 * concatenation of its Text children - held two ways at once:
 *
 *   - what the page wrote, per node, in `box.characterDataSources` (and, for a
 *     script, in the `scramjet-attr_script-source` attribute, which is
 *     where the HTML rewriter leaves it and which survives cloning)
 *   - what the document holds, which is the rewritten whole in the *first* Text
 *     child with every later one emptied, so that the browser's own
 *     concatenation is exactly the rewritten program
 *
 * Every member that can change that text - `textContent`, `innerText`,
 * `script.text`, the `CharacterData` mutators, and every insertion method that
 * can put a Text node under a script - re-derives the first from its parts and
 * rewrites it whole. Rewriting a fragment on its own is not an option: half a
 * program does not parse, and the half that does would run unrewritten.
 *
 * The order matters as much as the content. A connected script that has not
 * executed yet is prepared - and runs - the moment its children change
 * (https://html.spec.whatwg.org/multipage/scripting.html#script-children-changed-steps),
 * so nothing may reach the DOM before it has been through the rewriter. That is
 * why an insertion blanks the text it is inserting, inserts it, and only then
 * writes the rewritten whole.
 *
 * The interceptors that use this live in `dom/node.ts`, `dom/markup.ts` (a
 * script's `innerHTML` is its source) and `dom/fragments.ts` (ranges).
 */
import type { ScramjetClient } from "./index";
/** A script or a style: an element whose children are code rather than text. */
export type RawTextKind = "script" | "style";
export declare class TextLayer {
    private readonly client;
    /**
     * The import maps the document has registered, in registration order, and
     * the source each was registered with. The browser reads a map once, when
     * the script is prepared - rewriting its text afterwards changes nothing -
     * so neither may the resolver in `client/shared/import.ts`.
     */
    private readonly importMaps;
    private readonly importMapSources;
    constructor(client: ScramjetClient);
    private get attrs();
    private get sources();
    /** `node`'s type, as `nodeType` reports it. */
    type(node: Node): number;
    /** `node`'s parent element, or null. */
    parent(node: Node): Element | null;
    private firstChild;
    private nextSibling;
    private previousSibling;
    private isText;
    private rawData;
    private writeData;
    /** Whether `element` is a script or a style, in HTML or in SVG. */
    kind(element: Element): RawTextKind | null;
    /**
     * https://html.spec.whatwg.org/multipage/scripting.html#the-script-element -
     * what the `type` and `language` attributes say this script block is. Read
     * through the mirror, because that is what the page believes it set.
     */
    private scriptBlockType;
    /**
     * How this element's text has to be rewritten, or null when it is not
     * rewritten at all - `<script type="application/json">` is data, and the
     * page has to get back exactly the bytes it wrote.
     */
    private rewriterFor;
    private rewriteImportMap;
    /** The Text children of `element`, in order. */
    textChildren(element: Element): CharacterData[];
    /**
     * https://dom.spec.whatwg.org/#dom-text-wholetext - the data of the
     * contiguous Text nodes around `node`, as the page wrote them. A comment or
     * an element between two of a script's Text children ends the run.
     */
    wholeText(node: CharacterData): string;
    /** One node's data, as the page wrote it. */
    data(node: CharacterData): string;
    /** The child text content of `element`, as the page wrote it. */
    source(element: Element): string;
    /** Record the script source alongside the element, the way the parser does. */
    private recordSource;
    /** Re-derive `element`'s live text from its children's recorded data. */
    sync(element: Element): void;
    /**
     * A stylesheet's children rewritten one by one, rather than folded into
     * the first: a sheet needs no single program, and folding re-rewrote the
     * whole sheet on every rule CSS-in-JS appended. Only taken when every
     * node ends at a rule boundary, so no `url(...)` can straddle two of them.
     * A node whose text only grew (`appendData`) has just the new part
     * rewritten. False when it doesn't apply, for `sync` to fold instead.
     */
    private syncStyleByNode;
    /**
     * Record `element` as a registered import map, with the source it has now,
     * if the browser would have registered it by this point: a connected
     * `importmap` script with something in it. Run before anything changes the
     * text of a script, since the text it had is the text that counts.
     */
    noteImportMap(element: Element): void;
    /**
     * The sources of every import map `document` has registered, in order.
     * A map the parser put down, or one inserted since the last look, is
     * picked up here - its text has not changed since, or it would have been
     * noted then.
     */
    registeredImportMaps(document: Document): string[];
    /** Replace the child text content of `element`, rewriting it. */
    setSource(element: Element, text: string): void;
    /** Replace one node's data, rewriting the element it belongs to. */
    setData(node: CharacterData, text: string): void;
    /**
     * `normalize` for the Text children of a script or a style, done over the
     * page's text - ahead of the native, which would get it wrong.
     *
     * The native merges and removes by the *live* data, and every Text child
     * after the first holds none: the rewritten whole is in the first. Left to
     * it, a Text node the page wrote after a comment would be removed as empty.
     * So each run of contiguous Text is merged into its first non-empty node
     * here, empty ones are removed, and each survivor that holds nothing live
     * is given a placeholder the native will leave alone. {@link sync}, which
     * the caller runs once the native is done, puts the live text back.
     *
     * https://dom.spec.whatwg.org/#dom-node-normalize
     */
    normalizeChildren(element: Element): void;
    /** Whether anything under `node` is a script or a style. */
    containsRawText(node: Node): boolean;
    /**
     * Carry the page's text over to a copy `cloneNode` or `importNode` just
     * made of `original`.
     *
     * The native copies what the document holds, which inside a script or a
     * style is the rewritten text. A Text node on its own is detached once
     * copied, so it simply gets the page's text back. A copied subtree keeps
     * the rewritten text, since it is still code, and each of its script and
     * style Text children is given the record its original had.
     */
    cloned(original: Node, clone: Node): void;
    /** `node`, if it is a script or a style, and every one under it. */
    private rawTextInclusiveDescendants;
    /**
     * The descendant text content of `node`, as the page wrote it.
     *
     * Only the branches that lead to a script or a style are walked here; a
     * subtree with neither under it is answered by the native `textContent`
     * in one call, which is what keeps `document.body.textContent` from being
     * a JS walk over the whole document.
     */
    descendantText(node: Node): string;
    /** A fresh Text node in `near`'s document, carrying `text` as its data. */
    createText(near: Node, text: string): Text;
    /**
     * Record what `node` says and empty it, without touching anything else.
     *
     * What a node about to be inserted into a script goes through, so that the
     * insertion - which can prepare and run the element - lands nothing the
     * rewriter has not seen.
     */
    blank(node: CharacterData): void;
    /**
     * Give `copy`, a Text node the native just made out of one of the page's,
     * the page's text `page`. Inside a script or a style that is its record,
     * and the document goes on holding code; anywhere else it is the data.
     */
    copied(copy: CharacterData, page: string): void;
    /**
     * Replace what `node` is recorded as saying, without re-deriving its
     * element - for a caller about to {@link sync} it anyway.
     */
    record(node: CharacterData, page: string): void;
    /** Hand `node` back its own text, for a move out of a script into plain text. */
    restore(node: CharacterData): void;
    /**
     * Record every Text child of a script or style that has no record yet.
     *
     * Run before anything changes the element's children. A script straight
     * out of the HTML rewriter has one Text child holding the rewritten
     * program and its source only in {@link SCRIPT_SOURCE_ATTRIBUTE}, which
     * answers for that child only while it is the only one - so the record has
     * to be taken while it still is.
     */
    adopt(element: Element): void;
    /** Whether `value` is really a Node - a brand check, not a prototype walk. */
    isNode(value: unknown): boolean;
    private asElement;
    /** The Text nodes an argument contributes to its new parent's text content. */
    private textNodesOf;
    /**
     * Give a connected script the node insertion its children just had.
     *
     * An insertion into a connected script that has not started prepares it,
     * and that is when it runs. The insertion here landed blanked text - so the
     * script was prepared with an empty source, which leaves it unstarted - and
     * the rewritten program only arrived afterwards as a data write, which
     * Blink does not prepare a script on. Inserting and removing an empty Text
     * node is an insertion with the program already in place: the script runs
     * then, still inside the page's call, where the native would have run it.
     * A script that has already started ignores both.
     */
    private reprepare;
    /**
     * Everything an insertion has to do around the native call, or null when
     * there is nothing to do.
     *
     * Text going *into* a script is recorded and blanked, so that the insertion
     * itself - which is a children-changed, and can execute the element - lands
     * nothing the rewriter has not seen. `done` then writes the rewritten
     * whole; `undo` puts every blanked node back the way it was, for an
     * insertion the native refused - a node that stays where it was must not
     * come out of a failed call emptied.
     *
     * Text coming *out of* one is handed back its own data, because outside a
     * script it is text like any other and the document should hold what it
     * reads as.
     */
    private insertion;
    /**
     * Run `insert`, a native insertion of `nodes` into `parent`, with every
     * Text node it moves into or out of a script or a style handled around it.
     * See {@link insertion}.
     */
    around<T>(parent: Node | null, nodes: readonly unknown[], insert: () => T): T;
    /**
     * Insert a new Text node carrying `value` into `parent` before
     * `reference`, as the page's text: rewritten whole when `parent` is a
     * script or a style. Throws what the native `insertBefore` throws.
     */
    insertText(parent: Node, reference: Node | null, value: string): Text;
    /**
     * `splitText` over the page's text rather than the rewritten text the
     * document holds. Only for a node inside a script or a style.
     */
    split(node: Text, offset: number): Text;
}
