export declare const Function_prototype_call: (this: Function, thisArg: any, ...argArray: any[]) => any;
export declare const Function_prototype_apply: (this: Function, thisArg: any, argArray?: any) => any;
export declare const Function_prototype_bind: (this: Function, thisArg: any, ...argArray: any[]) => any;
export declare const Function_call: any;
export declare const Function_apply: any;
export declare const Function_bind: any;
export declare const String: StringConstructor;
export declare const String_fromCodePoint: (...codePoints: number[]) => string;
export declare const String_fromCharCode: (...codes: number[]) => string;
export declare const String_prototype_toLowerCase: () => string;
export declare const String_prototype_split: {
    (separator: string | RegExp, limit?: number): string[];
    (splitter: {
        [Symbol.split](string: string, limit?: number): string[];
    }, limit?: number): string[];
};
export declare const String_prototype_trim: () => string;
export declare const String_prototype_startsWith: (searchString: string, position?: number) => boolean;
export declare const String_prototype_indexOf: (searchString: string, position?: number) => number;
export declare const String_prototype_substring: (start: number, end?: number) => string;
export declare const String_prototype_charCodeAt: (index: number) => number;
export declare const String_toLowerCase: any;
export declare const String_charCodeAt: any;
export declare const String_split: any;
export declare const String_trim: any;
export declare const String_startsWith: any;
export declare const String_prototype_endsWith: (searchString: string, endPosition?: number) => boolean;
export declare const String_endsWith: (s: string, search: string) => boolean;
export declare const String_indexOf: any;
export declare const String_substring: any;
export declare const String_prototype_replace: {
    (searchValue: string | RegExp, replaceValue: string): string;
    (searchValue: string | RegExp, replacer: (substring: string, ...args: any[]) => string): string;
    (searchValue: {
        [Symbol.replace](string: string, replaceValue: string): string;
    }, replaceValue: string): string;
    (searchValue: {
        [Symbol.replace](string: string, replacer: (substring: string, ...args: any[]) => string): string;
    }, replacer: (substring: string, ...args: any[]) => string): string;
};
export declare const String_replace: any;
export declare const String_slice: (s: string, start?: number, end?: number) => string;
export declare const String_codePointAt: (s: string, index: number) => number | undefined;
/**
 * `String.prototype.replace` with a regex is not enough to be safe from the
 * page: it dispatches to `RegExp.prototype[Symbol.replace]`, looked up at call
 * time on a prototype the page shares with us and can overwrite. `exec` is the
 * primitive underneath, and snapshotting it means a page cannot see - or
 * rewrite - what any of our own regexes are matching against.
 */
export declare const RegExp_prototype_exec: (string: string) => RegExpExecArray | null;
export declare const RegExp_exec: (regex: RegExp, s: string) => RegExpExecArray | null;
export declare const Number: NumberConstructor;
export declare const Number_parseInt: (string: string, radix?: number) => number;
export declare const Number_isSafeInteger: (number: unknown) => boolean;
export declare const Number_isFinite: (number: unknown) => boolean;
export declare const Number_isNaN: (number: unknown) => boolean;
export declare const Number_isInteger: (number: unknown) => boolean;
export declare const Number_toString: (n: number, radix?: number) => string;
export declare const BigInt: BigIntConstructor;
export declare const BigInt_asIntN: (bits: number, int: bigint) => bigint;
export declare const BigInt_asUintN: (bits: number, int: bigint) => bigint;
export declare const encodeURIComponent: typeof globalThis.encodeURIComponent;
export declare const Symbol_iterator: typeof Symbol.iterator;
/**
 * `OrdinaryHasInstance`, as `Function.prototype[Symbol.hasInstance]` exposes
 * it. Called directly rather than through `instanceof`, which consults the
 * right-hand side's own `Symbol.hasInstance` first - and a page can define one
 * on any interface object it likes.
 */
export declare const Function_hasInstance: (ctor: object, value: unknown) => boolean;
export declare const Object_keys: {
    (o: object): string[];
    (o: {}): string[];
};
export declare const Object_values: {
    <T>(o: {
        [s: string]: T;
    } | ArrayLike<T>): T[];
    (o: {}): any[];
};
export declare const Object_entries: {
    <T>(o: {
        [s: string]: T;
    } | ArrayLike<T>): [string, T][];
    (o: {}): [string, any][];
};
export declare const Object_hasOwn: (o: object, v: PropertyKey) => boolean;
export declare const Object_getOwnPropertyNames: (o: any) => string[];
export declare const Object_getOwnPropertyDescriptor: (o: any, p: PropertyKey) => PropertyDescriptor | undefined;
export declare const Object_getOwnPropertyDescriptors: <T>(o: T) => { [P in keyof T]: TypedPropertyDescriptor<T[P]>; } & {
    [x: string]: PropertyDescriptor;
};
export declare const Object_getOwnPropertySymbols: (o: any) => symbol[];
export declare const Object_defineProperty: <T>(o: T, p: PropertyKey, attributes: PropertyDescriptor & ThisType<any>) => T;
export declare const Object_defineProperties: <T>(o: T, properties: PropertyDescriptorMap & ThisType<any>) => T;
export declare const Object_setPrototypeOf: (o: any, proto: object | null) => any;
export declare const Object_getPrototypeOf: (o: any) => any;
export declare const Object_create: {
    (o: object | null): any;
    (o: object | null, properties: PropertyDescriptorMap & ThisType<any>): any;
};
export declare const Object_assign: {
    <T extends {}, U>(target: T, source: U): T & U;
    <T extends {}, U, V>(target: T, source1: U, source2: V): T & U & V;
    <T extends {}, U, V, W>(target: T, source1: U, source2: V, source3: W): T & U & V & W;
    (target: object, ...sources: any[]): any;
};
export declare const Object_freeze: {
    <T extends Function>(f: T): T;
    <T extends {
        [idx: string]: U | null | undefined | object;
    }, U extends string | bigint | number | boolean | symbol>(o: T): Readonly<T>;
    <T>(o: T): Readonly<T>;
};
export declare const Reflect_get: typeof Reflect.get;
export declare const Reflect_set: typeof Reflect.set;
export declare const Reflect_has: typeof Reflect.has;
export declare const Reflect_ownKeys: typeof Reflect.ownKeys;
export declare const Reflect_construct: typeof Reflect.construct;
export declare const Reflect_apply: typeof Reflect.apply;
export declare const Reflect_defineProperty: typeof Reflect.defineProperty;
export declare const Reflect_deleteProperty: typeof Reflect.deleteProperty;
export declare const Reflect_getOwnPropertyDescriptor: typeof Reflect.getOwnPropertyDescriptor;
export declare const AsyncFunction_prototype: any;
export declare const ArrayBuffer_isView: (arg: any) => arg is ArrayBufferView;
/**
 * The browser's UA client hints, in whichever realm this is - a service worker
 * has them too. Absent outside Chromium, and outside a browser.
 */
export declare const Navigator_userAgentData: {
    getHighEntropyValues(hints: string[]): Promise<Record<string, unknown>>;
};
export declare const WebAssembly_Module: {
    new (bytes: BufferSource): WebAssembly.Module;
    prototype: WebAssembly.Module;
    customSections(moduleObject: WebAssembly.Module, sectionName: string): ArrayBuffer[];
    exports(moduleObject: WebAssembly.Module): WebAssembly.ModuleExportDescriptor[];
    imports(moduleObject: WebAssembly.Module): WebAssembly.ModuleImportDescriptor[];
};
export declare const selfLocation: Location | WorkerLocation | undefined;
export declare const ArrayBuffer_prototype_byteLength: () => any;
/**
 * %TypedArray%.prototype's `byteLength` getter, taken through `Uint8Array`'s
 * prototype chain. `view.byteLength` would go through the page-writable
 * accessor; this is the slot itself.
 */
export declare const TypedArray_prototype_byteLength: () => any;
export declare const SharedArrayBuffer_prototype_byteLength: () => any;
/**
 * The mutating array methods. Calling one on an ordinary array is still not
 * safe from the page: `push` stores with [[Set]], which finds a setter the page
 * put on `Array.prototype[n]`. Use them on arrays with no prototype (see
 * `nullArray` in shared/htmlparser/safe.ts).
 */
type ArrayOf<T> = {
    length: number;
    [index: number]: T;
};
export declare const Array_push: <T>(array: ArrayOf<T>, ...items: T[]) => number;
export declare const Array_pop: <T>(array: ArrayOf<T>) => T | undefined;
export declare const Array_shift: <T>(array: ArrayOf<T>) => T | undefined;
export declare const Array_unshift: <T>(array: ArrayOf<T>, ...items: T[]) => number;
export declare const Array_splice: <T>(array: ArrayOf<T>, start: number, deleteCount: number, ...items: T[]) => T[];
export declare const Array_includes: <T>(array: ArrayOf<T>, search: unknown, from?: number) => boolean;
export declare const Uint16Array: Uint16ArrayConstructor;
export declare const Array_from: {
    <T>(arrayLike: ArrayLike<T>): T[];
    <T, U>(arrayLike: ArrayLike<T>, mapfn: (v: T, k: number) => U, thisArg?: any): U[];
    <T>(iterable: Iterable<T> | ArrayLike<T>): T[];
    <T, U>(iterable: Iterable<T> | ArrayLike<T>, mapfn: (v: T, k: number) => U, thisArg?: any): U[];
};
export declare const Array_isArray: (arg: any) => arg is any[];
export declare const Array_of: <T>(...items: T[]) => T[];
export declare const Array_sort: <T>(array: T[], compare?: (a: T, b: T) => number) => T[];
export declare const Array_join: (array: unknown[], separator?: string) => string;
export declare const Array_indexOf: <T>(array: readonly T[] | {
    length: number;
    [index: number]: T;
}, search: unknown, from?: number) => number;
/**
 * `filter` and `map` rather than the methods, for the same reason everything
 * else here is captured: the page can replace `Array.prototype.filter`. They
 * are also the array operations that do *not* run the iteration protocol -
 * unlike `for...of`, destructuring and spread, which reach
 * `%IteratorPrototype%[@@iterator]` and `Array.prototype[@@iterator]`, both of
 * which are writable and configurable. See `no-unsafe-iteration`.
 */
export declare const Array_filter: <T>(array: T[], predicate: (value: T, index: number) => unknown) => T[];
export declare const Array_map: <T, U>(array: T[], transform: (value: T, index: number) => U) => U[];
/**
 * A `for...of`-able view of `items` that a page cannot hijack.
 *
 * `for...of`, array destructuring and spread all run the iteration protocol,
 * and every lookup in it lands somewhere a page can write: `@@iterator` on
 * `Array.prototype` and on `%IteratorPrototype%`, `next` on the iterator's own
 * prototype, and `done`/`value` whenever the result object inherits them.
 * Reaching the *value* through `client.native` does not help, because the
 * iteration never touches the native.
 *
 * This hands back a protocol built entirely from own properties of objects
 * created right here, so each of those lookups resolves before it reaches
 * anything the page can reassign. `for (const x of drain(xs))` is then exactly
 * as safe as an indexed loop, and reads like the loop it replaces.
 *
 * `items` has to be something already safe to index: an array this code built
 * - `Object_keys`, `Reflect_ownKeys`, a literal, a native's return value - and
 * not a live platform collection, whose `length` is a page-replaceable
 * accessor in its own right.
 *
 * Costs roughly ten times an indexed loop per element. That is nothing at the
 * sizes it is used on here, and it is the one reason `SingletonBox.instanceof`
 * stays indexed.
 */
export declare function drain<T>(items: ArrayLike<T>): Iterable<T>;
export declare const JSON_parse: (text: string, reviver?: (this: any, key: string, value: any) => any) => any;
export declare const JSON_stringify: {
    (value: any, replacer?: (this: any, key: string, value: any) => any, space?: string | number): string;
    (value: any, replacer?: (number | string)[] | null, space?: string | number): string;
};
export declare const TextEncoder_encode: any;
export declare const TextDecoder_decode: any;
export declare const Performance_now: any;
export declare const Crypto_getRandomValues: any;
export declare const btoa: typeof globalThis.btoa;
export declare const atob: typeof globalThis.atob;
export declare const URL_createObjectURL: any;
export declare const URL_revokeObjectURL: any;
export declare const Error: ErrorConstructor;
export declare const Error_prototype_toString: () => string;
export declare const TypeError: TypeErrorConstructor;
export declare const Math_random: () => number;
export declare const Math_min: (...values: number[]) => number;
export declare const Math_max: (...values: number[]) => number;
export declare const Math_floor: (x: number) => number;
export declare const Math_trunc: (x: number) => number;
export declare const Math_fround: (x: number) => number;
export declare const Promise_resolve: any;
export declare const Promise_reject: any;
export declare const Promise_then: any;
/**
 * `Promise.all`, without the parts of it a page can reach.
 *
 * Binding the native only fixes which `all` runs. It still walks its argument
 * with the iteration protocol, through the page-replaceable
 * `Array.prototype[@@iterator]`, and settles each element by calling its
 * `then` - `Promise.prototype.then`, also page-writable. Either would let a
 * page choose what an awaited batch resolved to. This indexes the array and
 * settles each element through the snapshotted `then`.
 *
 * `items` has to be safe to index, as for `drain`.
 */
export declare function Promise_all<T>(items: ArrayLike<T | PromiseLike<T>>): Promise<Awaited<T>[]>;
export declare const Symbol_for: (key: string) => symbol;
declare const WrappedBrand: unique symbol;
type WrappedInstance<T> = T extends object ? Wrapped<T> : T;
type ConstructorPrototype<T> = T extends {
    prototype: infer P;
} ? P : never;
/**
 * Order matters in both pairs, because the weak collections are structural
 * subsets of the strong ones: `WeakSet` asks only for `add`/`has`/`delete`, all
 * of which `Set` has, so `Set<any> extends WeakSet<any>` is *true*. Testing the
 * weak one first therefore matches everything and types every `Set` as a
 * `WeakSet` — which is what constrained `_Set`'s member to `object`. The
 * reverse is not true (a `WeakSet` has no `size`/`forEach`/iterator), so
 * strong-first is unambiguous.
 */
type InstantiatePrototype<P, Params extends unknown[]> = Params extends [
    infer A,
    infer B
] ? P extends Map<any, any> ? Map<A, B> : P extends WeakMap<any, any> ? WeakMap<A & WeakKey, B> : P : Params extends [infer A] ? P extends Set<any> ? Set<A> : P extends WeakSet<any> ? WeakSet<A & WeakKey> : P : P;
type WrappedCtorStatics<T> = Pick<T, Exclude<keyof T, "prototype">>;
type WrappedCtor<T, Params extends unknown[], New extends abstract new (...a: any) => any> = New & WrappedCtorStatics<T> & {
    prototype: Wrapped<InstantiatePrototype<ConstructorPrototype<T>, Params>>;
    readonly [WrappedBrand]: T;
};
/**
 * The four collection constructors, and `Uint8Array`, get hand-written
 * signatures rather than `infer Args` off the source. Inferring from an
 * overloaded constructor picks one overload arbitrarily, which is how
 * `new _Map()` ended up demanding an argument and `new _Uint8Array(n)`
 * demanding none; writing them out keeps the initialiser optional and gives
 * the type parameter a default, so `new _Set()`, `new _Set<string>()` and
 * `new _Set(["a"])` all behave like the real thing.
 *
 * Strong collections are tested before weak ones - see InstantiatePrototype.
 */
type WrappedConstructor<T> = ConstructorPrototype<T> extends Map<any, any> ? WrappedCtor<T, [
    unknown,
    unknown
], {
    new <K = any, V = any>(entries?: readonly (readonly [K, V])[] | Iterable<readonly [K, V]> | null): Wrapped<Map<K, V>>;
}> : ConstructorPrototype<T> extends Set<any> ? WrappedCtor<T, [
    unknown
], {
    new <U = any>(values?: readonly U[] | Iterable<U> | null): Wrapped<Set<U>>;
}> : ConstructorPrototype<T> extends WeakMap<any, any> ? WrappedCtor<T, [
    WeakKey,
    unknown
], {
    new <K extends WeakKey = WeakKey, V = any>(entries?: readonly (readonly [K, V])[] | null): Wrapped<WeakMap<K, V>>;
}> : ConstructorPrototype<T> extends WeakSet<any> ? WrappedCtor<T, [
    WeakKey
], {
    new <U extends WeakKey = WeakKey>(values?: readonly U[] | null): Wrapped<WeakSet<U>>;
}> : ConstructorPrototype<T> extends Uint8Array<ArrayBufferLike> ? WrappedCtor<T, [
], {
    new (length?: number): Wrapped<Uint8Array>;
    new (source: ArrayLike<number> | Iterable<number>): Wrapped<Uint8Array>;
    new (buffer: ArrayBufferLike, byteOffset?: number, length?: number): Wrapped<Uint8Array>;
}> : T extends abstract new (...args: infer Args) => infer Instance ? Omit<T, "prototype"> & {
    new (...args: Args): WrappedInstance<Instance>;
    prototype: WrappedInstance<Instance>;
    readonly [WrappedBrand]: T;
} : never;
export type Wrapped<T> = T extends abstract new (...args: any) => any ? WrappedConstructor<T> : T & {
    readonly [WrappedBrand]: T;
};
export declare const _URL: Omit<{
    new (url: string | URL, base?: string | URL): URL;
    prototype: URL;
    canParse(url: string | URL, base?: string | URL): boolean;
    createObjectURL(obj: Blob | MediaSource): string;
    parse(url: string | URL, base?: string | URL): URL | null;
    revokeObjectURL(url: string): void;
}, "prototype"> & {
    new (url: string | URL, base?: string | URL): URL & {
        readonly [WrappedBrand]: URL;
    };
    prototype: URL & {
        readonly [WrappedBrand]: URL;
    };
    readonly [WrappedBrand]: {
        new (url: string | URL, base?: string | URL): URL;
        prototype: URL;
        canParse(url: string | URL, base?: string | URL): boolean;
        createObjectURL(obj: Blob | MediaSource): string;
        parse(url: string | URL, base?: string | URL): URL | null;
        revokeObjectURL(url: string): void;
    };
};
export type _URL = Wrapped<URL>;
export declare const _Headers: Omit<{
    new (init?: HeadersInit): Headers;
    prototype: Headers;
}, "prototype"> & {
    new (init?: HeadersInit): Headers & {
        readonly [WrappedBrand]: Headers;
    };
    prototype: Headers & {
        readonly [WrappedBrand]: Headers;
    };
    readonly [WrappedBrand]: {
        new (init?: HeadersInit): Headers;
        prototype: Headers;
    };
};
export type _Headers = Wrapped<Headers>;
export declare const _Date: Omit<DateConstructor, "prototype"> & {
    new (value: string | number | Date): Date & {
        readonly [WrappedBrand]: Date;
    };
    prototype: Date & {
        readonly [WrappedBrand]: Date;
    };
    readonly [WrappedBrand]: DateConstructor;
};
export type _Date = Wrapped<Date>;
export declare const _URLSearchParams: Omit<{
    new (init?: string[][] | Record<string, string> | string | URLSearchParams): URLSearchParams;
    prototype: URLSearchParams;
}, "prototype"> & {
    new (init?: string | Record<string, string> | URLSearchParams | string[][]): URLSearchParams & {
        readonly [WrappedBrand]: URLSearchParams;
    };
    prototype: URLSearchParams & {
        readonly [WrappedBrand]: URLSearchParams;
    };
    readonly [WrappedBrand]: {
        new (init?: string[][] | Record<string, string> | string | URLSearchParams): URLSearchParams;
        prototype: URLSearchParams;
    };
};
export type _URLSearchParams = Wrapped<URLSearchParams>;
export declare const _RegExp: Omit<RegExpConstructor, "prototype"> & {
    new (pattern: string | RegExp, flags?: string): RegExp & {
        readonly [WrappedBrand]: RegExp;
    };
    prototype: RegExp & {
        readonly [WrappedBrand]: RegExp;
    };
    readonly [WrappedBrand]: RegExpConstructor;
};
export type _RegExp = Wrapped<RegExp>;
export declare const _Set: WrappedCtor<SetConstructor, [unknown], new <U = any>(values?: readonly U[] | Iterable<U> | null) => Wrapped<Set<U>>>;
export type _Set<T> = Wrapped<Set<T>>;
export declare const _Map: WrappedCtor<MapConstructor, [unknown, unknown], new <K = any, V = any>(entries?: readonly (readonly [K, V])[] | Iterable<readonly [K, V]> | null) => Wrapped<Map<K, V>>>;
export type _Map<K, V> = Wrapped<Map<K, V>>;
export declare const _WeakSet: WrappedCtor<WeakSetConstructor, [WeakKey], new <U extends WeakKey = WeakKey>(values?: readonly U[] | null) => Wrapped<WeakSet<U>>>;
export type _WeakSet<T extends WeakKey> = Wrapped<WeakSet<T>>;
export declare const _WeakMap: WrappedCtor<WeakMapConstructor, [WeakKey, unknown], new <K extends WeakKey = WeakKey, V = any>(entries?: readonly (readonly [K, V])[] | null) => Wrapped<WeakMap<K, V>>>;
export type _WeakMap<K extends WeakKey, V> = Wrapped<WeakMap<K, V>>;
export declare const _Uint8Array: WrappedCtor<Uint8ArrayConstructor, [], {
    new (length?: number): Wrapped<Uint8Array>;
    new (source: ArrayLike<number> | Iterable<number>): Wrapped<Uint8Array>;
    new (buffer: ArrayBufferLike, byteOffset?: number, length?: number): Wrapped<Uint8Array>;
}>;
export type _Uint8Array = Wrapped<Uint8Array>;
export declare const _TextDecoder: Omit<{
    new (label?: string, options?: TextDecoderOptions): TextDecoder;
    prototype: TextDecoder;
}, "prototype"> & {
    new (label?: string, options?: TextDecoderOptions): TextDecoder & {
        readonly [WrappedBrand]: TextDecoder;
    };
    prototype: TextDecoder & {
        readonly [WrappedBrand]: TextDecoder;
    };
    readonly [WrappedBrand]: {
        new (label?: string, options?: TextDecoderOptions): TextDecoder;
        prototype: TextDecoder;
    };
};
export type _TextDecoder = Wrapped<TextDecoder>;
export declare const _TextEncoder: Omit<{
    new (): TextEncoder;
    prototype: TextEncoder;
}, "prototype"> & {
    new (): TextEncoder & {
        readonly [WrappedBrand]: TextEncoder;
    };
    prototype: TextEncoder & {
        readonly [WrappedBrand]: TextEncoder;
    };
    readonly [WrappedBrand]: {
        new (): TextEncoder;
        prototype: TextEncoder;
    };
};
export type _TextEncoder = Wrapped<TextEncoder>;
export declare const _Blob: Omit<{
    new (blobParts?: BlobPart[], options?: BlobPropertyBag): Blob;
    prototype: Blob;
}, "prototype"> & {
    new (blobParts?: BlobPart[], options?: BlobPropertyBag): Blob & {
        readonly [WrappedBrand]: Blob;
    };
    prototype: Blob & {
        readonly [WrappedBrand]: Blob;
    };
    readonly [WrappedBrand]: {
        new (blobParts?: BlobPart[], options?: BlobPropertyBag): Blob;
        prototype: Blob;
    };
};
export type _Blob = Wrapped<Blob>;
export declare function makeWrap<T extends object>(source: T): Wrapped<T>;
export {};
