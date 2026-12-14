import type { ScramjetClient } from "./index";
type TrustedType = "TrustedHTML" | "TrustedScript" | "TrustedScriptURL";
export declare function nodeClient(client: ScramjetClient, node: Node): ScramjetClient;
export declare function isTrustedScript(client: ScramjetClient, value: unknown): boolean;
export declare function trustedEvalString(client: ScramjetClient, value: unknown): string;
/** Validate the original input BEFORE rewriting; callbacks must never see proxy code. */
export declare function trustedString(client: ScramjetClient, value: unknown, type: TrustedType, sink: string): string;
export {};
