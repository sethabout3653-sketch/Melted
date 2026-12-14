import type { Handler } from "./Parser";
import { type NullRecord, type NullArray } from "./safe";
export declare enum ElementType {
    /** The document or fragment everything else hangs off. */
    Root = "root",
    Text = "text",
    /** `<? ... ?>` and `<!doctype ...>`. */
    Directive = "directive",
    Comment = "comment",
    CDATA = "cdata",
    Tag = "tag"
}
export type ParentNode = Document | Element | CDATA;
export type ChildNode = Text | Comment | ProcessingInstruction | Element | CDATA;
export type AnyNode = ParentNode | ChildNode;
declare abstract class Node {
    abstract readonly type: ElementType;
    parent: ParentNode | null;
}
declare abstract class DataNode extends Node {
    data: string;
    constructor(data: string);
}
export declare class Text extends DataNode {
    readonly type = ElementType.Text;
}
export declare class Comment extends DataNode {
    readonly type = ElementType.Comment;
}
/** Processing instructions, including doctypes. */
export declare class ProcessingInstruction extends DataNode {
    name: string;
    readonly type = ElementType.Directive;
    constructor(name: string, data: string);
}
declare abstract class NodeWithChildren extends Node {
    readonly children: NullArray<ChildNode>;
    constructor(children?: ArrayLike<ChildNode>);
    /** Add `nodes` at the end of this node's children. */
    append(nodes: ArrayLike<ChildNode>): void;
    /** Add `nodes`, in order, in front of this node's existing children. */
    prepend(nodes: ArrayLike<ChildNode>): void;
    /** Add `nodes`, in order, before the child currently at `index`. */
    insertAt(index: number, nodes: ArrayLike<ChildNode>): void;
    /** Swap the child at `index` for `node`. */
    replaceChild(index: number, node: ChildNode): void;
}
export declare class CDATA extends NodeWithChildren {
    readonly type = ElementType.CDATA;
}
/** The root node, of a document or of a fragment. */
export declare class Document extends NodeWithChildren {
    readonly type = ElementType.Root;
}
export declare class Element extends NodeWithChildren {
    name: string;
    readonly type = ElementType.Tag;
    /** Attribute names to values. No prototype, so `name in attribs` is exact. */
    readonly attribs: NullRecord<string>;
    constructor(name: string, attribs?: {
        [name: string]: string;
    }, children?: ArrayLike<ChildNode>);
}
/**
 * Builds a {@link Document} out of parser events. The replacement for
 * domhandler's `DomHandler`, minus the options scramjet never set.
 */
export declare class DomBuilder implements Partial<Handler> {
    root: Document;
    /** Open elements, innermost last. */
    private tagStack;
    /** A data node that is still being written to. */
    private lastNode;
    /**
     * How many elements are still open. When it is zero, everything in
     * `root.children` is complete; otherwise only the last root child is
     * still being built.
     */
    get openElements(): number;
    onreset(): void;
    onerror(error: Error): void;
    onclosetag(): void;
    onopentag(name: string, attribs: NullRecord<string>): void;
    ontext(data: string): void;
    oncomment(data: string): void;
    oncommentend(): void;
    oncdatastart(): void;
    oncdataend(): void;
    onprocessinginstruction(name: string, data: string): void;
    private addNode;
}
export {};
