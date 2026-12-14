/**
 * A string- or number-keyed dictionary with no prototype. Reads of absent keys
 * return `undefined` rather than whatever the page defined on
 * `Object.prototype`, and writes can't hit an inherited setter.
 */
export type NullRecord<V> = {
    [key: string]: V;
};
export declare function nullRecord<V>(): NullRecord<V>;
/**
 * Copy an object's own enumerable string keys into a {@link NullRecord}, or
 * return it as-is when it already has no prototype.
 */
export declare function toNullRecord<V>(source: {
    [key: string]: V;
}): NullRecord<V>;
/**
 * An array with no prototype. Out-of-range reads come back `undefined` and
 * stores to new indices can't reach a setter, where on an ordinary array both
 * would go to the page's `Array.prototype`. It has no methods either: use the
 * call-bound `Array_push`/`Array_shift`/... from the snapshot, and indexed
 * loops rather than iteration.
 */
export type NullArray<T> = {
    length: number;
    [index: number]: T;
};
/** Strip the prototype from `items`, a fresh array literal. */
export declare function nullArray<T>(items?: T[]): NullArray<T>;
/**
 * A frozen, prototype-less array of numbers - stands in for the tokenizer's
 * `Uint8Array` sequences, whose `length` is a getter on the page's
 * `%TypedArray%.prototype`.
 */
export type Sequence = readonly number[];
export declare function sequence(bytes: number[]): Sequence;
/** `Set<string>`, backed by a {@link NullRecord}. */
export declare class SafeSet {
    private readonly values;
    constructor(values: readonly string[]);
    has(value: string): boolean;
}
/** `Map<string | number, V>`, backed by a {@link NullRecord}. */
export declare class SafeMap<K extends string | number, V> {
    private readonly entries;
    constructor(entries: readonly (readonly [K, V])[]);
    get(key: K): V | undefined;
    has(key: K): boolean;
}
