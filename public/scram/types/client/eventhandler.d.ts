import type { ScramjetClient } from "./client";
/**
 * The IDL `EventHandler` - typed as its callback, though a non-callable
 * object is a value it can hold too (see `set`).
 */
type EventHandler = ((event: Event) => any) | null;
/**
 * https://html.spec.whatwg.org/multipage/webappapis.html#event-handlers
 *
 * One event handler IDL attribute - `onmessage`, `onopen`, ... - on an object
 * scramjet fakes, where there is no native slot to fall through to.
 *
 * The handler is a real event listener on the target, as it is natively, and
 * that listener is added when the handler is first set, not when the object
 * is made. That is what decides where it runs: after
 * `ws.addEventListener("message", a); ws.onmessage = b`, `a` runs first.
 * Replacing the handler keeps the listener's place; clearing it removes the
 * listener, so setting one again puts it at the end.
 *
 * Not for `Window`'s `onerror` or `onbeforeunload`, whose processing differs.
 */
export declare class EventHandlerSlot {
    private readonly client;
    private readonly target;
    private readonly type;
    /** https://html.spec.whatwg.org/multipage/webappapis.html#event-handler-value */
    private value;
    /** https://html.spec.whatwg.org/multipage/webappapis.html#event-handler-listener */
    private listener;
    constructor(client: ScramjetClient, target: EventTarget, type: string);
    /** https://html.spec.whatwg.org/multipage/webappapis.html#event-handler-idl-attributes */
    get(): EventHandler;
    /**
     * `EventHandler` is `[LegacyTreatNonObjectAsNull]`, so anything that is
     * not an object is null, and an object that is not callable is kept - it
     * reads back as itself and does nothing when the event fires.
     */
    set(value: unknown): void;
    /** https://html.spec.whatwg.org/multipage/webappapis.html#activate-an-event-handler */
    private activate;
    /** https://html.spec.whatwg.org/multipage/webappapis.html#deactivate-an-event-handler */
    private deactivate;
    /**
     * https://html.spec.whatwg.org/multipage/webappapis.html#the-event-handler-processing-algorithm
     *
     * `event` is whatever the dispatch hands a listener, which is the stand-in
     * `shared/event.ts` makes. A throw is left to go up: the dispatch reports
     * it, as it does for any listener.
     */
    private process;
    /**
     * The hooked methods, so the listener gets the page's stand-in event. The
     * natives only if a slot is made before `hook` has finished, which nothing
     * does.
     */
    private listenerMethods;
}
export {};
