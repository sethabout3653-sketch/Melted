import { URLMeta } from "./url";
import { ScramjetContext } from "../../shared";
import { RawHeaders } from "@mercuryworkshop/proxy-transports";
export type ForeignContext = "svg" | "math" | "html";
/**
 * Where a script element's original source is kept, in base64.
 *
 * Under the prefix every internal attribute shares, so it is hidden like the
 * rest - but not under the `scramjet-attr-` a mirror is named with. As
 * `scramjet-attr-script-source-src` it was also the mirror of a page's own
 * `script-source-src` attribute, and every lookup of that name found the
 * source instead.
 */
export declare const SCRIPT_SOURCE_ATTRIBUTE = "scramjet-attr_script-source";
export type HtmlContext = {
    loadScripts: boolean;
    inline: boolean;
    source: string;
    apisource?: string;
    headers?: RawHeaders;
    foreignContext?: ForeignContext;
    xmlMode?: boolean;
    scriptingEnabled?: boolean;
    /**
     * document.referrer for the document being rewritten, when it is one the
     * proxy served. Documents it never saw, like srcdoc, have none.
     */
    referrer?: string;
};
export declare class IncrementalHtmlRewriter {
    private readonly context;
    private readonly meta;
    private readonly htmlcontext;
    private readonly builder;
    private readonly parser;
    /** Per child of the root, by index: how much of its output went out. */
    private readonly emittedLengths;
    /** Per child of the root, by index: its rewrite, once it is complete. */
    private readonly rewrittenNodes;
    private ended;
    constructor(context: ScramjetContext, meta: URLMeta, htmlcontext: HtmlContext);
    write(html: string): string;
    end(html?: string): string;
    private flush;
    private getAvailableOutput;
}
export declare function rewriteHtml(html: string, context: ScramjetContext, meta: URLMeta, htmlcontext: HtmlContext): string;
/**
 * Undo {@link rewriteHtml} over a serialization.
 *
 * `context` is what lets a style element's text be un-rewritten; without it the
 * markup comes back with the rewritten stylesheet still in it, which is a
 * difference the page can see in `innerHTML`. Every client call passes one.
 */
export declare function unrewriteHtml(html: string, foreignContext?: ForeignContext, context?: ScramjetContext): string;
/**
 * https://html.spec.whatwg.org/multipage/images.html#parse-a-srcset-attribute
 *
 * A candidate's URL runs to the next whitespace, commas and all - CDN image
 * URLs carry them (`…_SX300,QL70_.jpg 2x`) - and its descriptors run to the
 * next comma outside parentheses. Splitting on commas cut such URLs apart.
 */
export declare function rewriteSrcset(srcset: string, context: ScramjetContext, meta: URLMeta): string;
/**
 * What an event handler content attribute's body runs first, so that its
 * `event` is the same stand-in a listener would have been handed - or
 * nothing at all when a listener would never have seen it.
 *
 * The browser compiles the attribute as a function of `event` and calls it
 * with the real event itself, past every listener wrapper scramjet has. So
 * the stand-in has to be made from inside: `event` is rebound to it before a
 * line of the page's code runs. The function answers itself for an event to
 * drop, since a falsy value is one a handler can be given. Only on the
 * elements where it is `event`: an SVG element's handler calls it `evt`, and
 * an assignment there would replace `window.event`.
 */
export declare function eventHandlerPrelude(context: ScramjetContext, element: string, attribute: string): string;
export declare const eventAttributes: string[];
