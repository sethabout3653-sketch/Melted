import { ScramjetClient } from "../index";
import { CallSite } from "../../shared/incumbency";
/**
 * What one rewritten script has to be made to look like, and how a frame is
 * traced back to it.
 */
export type ScriptRealm = {
    /**
     * The realm the script was evaluated in, and the whole point of the
     * exercise - `SingletonBox` is shared across the client tree, so a record
     * in it says nothing about which realm without the client that put it there.
     *
     * Sound because `registerrealmfn` is installed per realm, on each realm's
     * own global: a script resolving that identifier necessarily reaches its
     * own realm's copy, so the client this closure captured is the script's.
     */
    client: ScramjetClient;
    /** the scramtag the rewriter stamped into this script's functions */
    tag: string;
};
/**
 * Only the modes that install anything. `none` records nothing and gets no
 * globals - a global nothing calls is a surface for nothing.
 */
export declare const enabled: (client: ScramjetClient) => boolean;
/**
 * The realm whose script is running, as the stamp modes record it: the
 * innermost rewritten call site on the stack.
 *
 * Null when nothing the rewriter touched is on the stack at all - a callback
 * the host invoked directly, where the answer is the backup incumbent settings
 * object and nothing has recorded one.
 */
export declare function incumbentClient(client: ScramjetClient): ScramjetClient | null;
/**
 * How many frames an `Intercept` member's body sits above its caller: the body
 * itself, the slot's body and dispatch, `invoke`, the proxy's `apply` - and
 * the trampoline, with `debugTrampolines` on.
 */
export declare const interceptDepth: (client: ScramjetClient) => 9 | 8;
/**
 * The incumbent for the member whose body called this, `depth` frames above
 * the page's call into it.
 *
 * https://html.spec.whatwg.org/multipage/webappapis.html#incumbent-settings-object
 *
 * The topmost script-having execution context's realm if there is one, judged
 * by the frame at the fixed offset alone - under `pst`, whether it is a script
 * that registered; under the stamp modes, the realm the last rewritten call
 * recorded - and the backup incumbent settings object stack's top otherwise.
 *
 * Null in `none`, which records nothing, and when there is no answer at all.
 */
export declare function incumbentFor(client: ScramjetClient, depth: number): ScramjetClient | null;
export default function (client: ScramjetClient, self: Self): void;
/**
 * The realm a PST stack frame belongs to: look up the registered script and
 * the client it ran in by its hash.
 */
export declare function realmForFrame(client: ScramjetClient, frame: CallSite): ScriptRealm | null;
