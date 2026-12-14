import type { ScramjetClient } from "./index";
import { _Map as Map } from "../shared/snapshot";
type Policy = Map<string, string[]>;
export type CspState = {
    policies: Policy[];
    flush: () => void;
};
/** The enforced policy container; it survives removal of a delivering meta. */
export declare function initializeCsp(client: ScramjetClient): CspState;
export declare function policiesFor(client: ScramjetClient): Policy[];
export declare function assertEvalAllowed(client: ScramjetClient): void;
export {};
