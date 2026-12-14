export declare const bytesToBase64: (bytes: Uint8Array) => string;
export declare const base64ToBytes: (base64: string) => Uint8Array;
export declare function base64Encode(text: string): string;
/**
 * The inverse of {@link bytesToBase64} over text.
 *
 * Not `atob`: that answers one character per *byte*, so any source outside
 * latin1 comes back mojibake - `atob(bytesToBase64(encode("é")))` is "Ã©".
 * The bytes are UTF-8, so they have to be decoded as UTF-8.
 */
export declare function base64Decode(base64: string): string;
