/**
 * WebIDL -> TypeScript type resolution.
 *
 * This is the type layer that makes `@Arguments`/`@Returns`/`@Type` on an
 * {@link Interceptor} check out. Every decorator argument is a literal slice of
 * WebIDL grammar (`"ByteString"`, `"USVString?"`, `"sequence<DOMString>"`,
 * `"(DOMString or Blob)"`, `"optional boolean async = true"`) and this file
 * turns those strings into the TS types they denote so the decorator can
 * verify the member it's attached to.
 *
 * The grammar handled here is the subset of
 * https://webidl.spec.whatwg.org/#idl-types that shows up in real specs:
 *
 *   type          := extAttrs? ( primitive | named | parameterized | union ) "?"?
 *   parameterized := ( "sequence" | "FrozenArray" | "ObservableArray" | "Promise" ) "<" type ">"
 *                  | "record" "<" stringType "," type ">"
 *   union         := "(" type ( " or " type )+ ")"
 *   argument      := extAttrs? "optional"? type "..."? identifier? ( " = " default )?
 *
 * Names that aren't primitives are resolved against {@link IDLNamedTypes}
 * first, then against the global scope (every `[Exposed]` interface has an
 * interface object, so `Blob` -> `typeof Blob` -> `Blob`). Dictionaries,
 * enums, typedefs and callback interfaces have no interface object, so they
 * have to live in {@link IDLNamedTypes} — add an entry when you hit one.
 *
 * NOTE: decorators here are the 2022-03 standard proposal, not the legacy
 * TS ones. swc needs `jsc.parser.decorators: true` and
 * `jsc.transform.decoratorVersion: "2022-03"` to compile them.
 */
import type { AnyFunction } from "../types";
/**
 * WebIDL primitive, string and buffer-alias types. These are the names that
 * can't be looked up in the global scope because they either aren't values at
 * all (`long`) or are typedefs with no interface object (`BufferSource`).
 */
export interface IDLPrimitives {
    undefined: undefined;
    /** legacy spelling, a handful of unmigrated specs still use it */
    void: undefined;
    boolean: boolean;
    byte: number;
    octet: number;
    short: number;
    "unsigned short": number;
    long: number;
    "unsigned long": number;
    "long long": number;
    "unsigned long long": number;
    float: number;
    "unrestricted float": number;
    double: number;
    "unrestricted double": number;
    /**
     * hr-time's typedef for `double`. It lives here rather than in
     * {@link IDLNamedTypes} because {@link IDL_PRIMITIVE_COERCERS} is keyed on
     * this interface - a name known only to the type layer resolves for the
     * decorator and then silently converts nothing at run time.
     */
    DOMHighResTimeStamp: number;
    bigint: bigint;
    DOMString: string;
    ByteString: string;
    USVString: string;
    /** cssom's typedef for DOMString */
    CSSOMString: string;
    object: object;
    symbol: symbol;
    any: any;
    BufferSource: ArrayBufferView | ArrayBuffer;
    /** css font loading's spelling of the same thing */
    BinaryData: ArrayBufferView | ArrayBuffer;
    AllowSharedBufferSource: ArrayBufferView | ArrayBuffer | SharedArrayBuffer;
    ArrayBufferView: ArrayBufferView;
}
/**
 * The values of every enum a {@link dictionaryReader} member is declared with.
 *
 * An enum has no interface object and no conversion `compileIDLType` can do on
 * its own - it needs the value list - so a reader that reimplements a
 * dictionary rather than handing it to the native has to be given them.
 *
 * Add an entry when a reader names an enum that isn't here; the reader throws
 * at install time rather than passing the value through unchecked.
 */
export declare const IDL_ENUM_VALUES: Record<string, readonly string[]>;
/**
 * Dictionaries, enums, typedefs and callback interfaces. None of these have an
 * interface object, so the global-scope fallback can't find them and they have
 * to be listed by hand.
 *
 * Seeded with what the client modules currently touch. If `FromIDL` hands you
 * an {@link IDLUnresolved} for a name that really does exist in a spec, the fix
 * is an entry here.
 */
export interface IDLNamedTypes {
    TrustedHTML: TrustedHTML;
    TrustedScript: TrustedScript;
    TrustedScriptURL: TrustedScriptURL;
    EventListener: EventListener;
    EventHandler: ((event: Event) => any) | null;
    EventHandlerNonNull: (event: Event) => any;
    Function: AnyFunction;
    VoidFunction: () => void;
    QueuingStrategySize: (chunk: any) => number;
    XMLHttpRequestBodyInit: Blob | BufferSource | FormData | URLSearchParams | string;
    BodyInit: ReadableStream | XMLHttpRequestBodyInit;
    HeadersInit: [string, string][] | Record<string, string> | Headers;
    RequestInfo: Request | string;
    BlobPart: BufferSource | Blob | string;
    Transferable: ArrayBuffer | MessagePort | ImageBitmap | OffscreenCanvas;
    TimerHandler: string | AnyFunction;
    MessageEventSource: WindowProxy | MessagePort | ServiceWorker;
    WindowProxy: Window;
    CookieList: CookieList;
    WebSocketCloseInfo: WebSocketCloseInfo;
    WebSocketOpenInfo: WebSocketOpenInfo;
    WebSocketStreamOptions: WebSocketStreamOptions;
    CSSStyleProperties: CSSStyleDeclaration;
    CSSFontFaceDescriptors: CSSStyleDeclaration;
    CSSMarginDescriptors: CSSStyleDeclaration;
    CSSPositionTryDescriptors: CSSStyleDeclaration;
    RequestMode: RequestMode;
    RequestCredentials: RequestCredentials;
    RequestCache: RequestCache;
    RequestRedirect: RequestRedirect;
    RequestDestination: RequestDestination;
    ReferrerPolicy: ReferrerPolicy;
    ResponseType: ResponseType;
    XMLHttpRequestResponseType: XMLHttpRequestResponseType;
    BinaryType: BinaryType;
    WorkerType: WorkerType;
    ShadowRootMode: ShadowRootMode;
    InsertPosition: InsertPosition;
    DocumentReadyState: DocumentReadyState;
    DOMParserSupportedType: DOMParserSupportedType;
    ScrollBehavior: ScrollBehavior;
    CookieSameSite: CookieSameSite;
    RequestInit: RequestInit;
    ResponseInit: ResponseInit;
    CacheQueryOptions: CacheQueryOptions;
    MultiCacheQueryOptions: MultiCacheQueryOptions;
    BlobPropertyBag: BlobPropertyBag;
    WorkerOptions: WorkerOptions;
    WorkletOptions: WorkletOptions;
    RegistrationOptions: RegistrationOptions;
    EventInit: EventInit;
    CustomEventInit: CustomEventInit;
    MessageEventInit: MessageEventInit;
    AddEventListenerOptions: AddEventListenerOptions;
    EventListenerOptions: EventListenerOptions;
    StructuredSerializeOptions: StructuredSerializeOptions;
    WindowPostMessageOptions: WindowPostMessageOptions;
    ShadowRootInit: ShadowRootInit;
    GetRootNodeOptions: GetRootNodeOptions;
    GetHTMLOptions: GetHTMLOptions;
    SetHTMLOptions: SetHTMLOptions;
    SetHTMLUnsafeOptions: SetHTMLUnsafeOptions;
    ScrollIntoViewOptions: ScrollIntoViewOptions;
    CookieInit: CookieInit;
    CookieListItem: CookieListItem;
    /** indexeddb's `databases()` entry - a dictionary, so no interface object */
    IDBDatabaseInfo: IDBDatabaseInfo;
    CookieStoreGetOptions: CookieStoreGetOptions;
    CookieStoreDeleteOptions: CookieStoreDeleteOptions;
    EventSourceInit: EventSourceInit;
    FontFaceDescriptors: FontFaceDescriptors;
}
type Whitespace = " " | "\n" | "\t";
type Trim<S extends string> = S extends `${Whitespace}${infer R}` ? Trim<R> : S extends `${infer R}${Whitespace}` ? Trim<R> : S;
/** Number of occurrences of `C` in `S`. */
type Count<S extends string, C extends string, N extends readonly 0[] = []> = S extends `${infer _}${C}${infer Rest}` ? Count<Rest, C, [...N, 0]> : N["length"];
/**
 * Whether every `<` and `(` in `S` is closed. Used to tell a real ` or `
 * separator from one nested inside a parameterized type — `(long or
 * sequence<(DOMString or Blob)>)` has three ` or `s but only one of them is
 * the top-level separator.
 */
type Balanced<S extends string> = Count<S, "<"> extends Count<S, ">"> ? Count<S, "("> extends Count<S, ")"> ? true : false : false;
/** `"unsigned long size"` -> `["unsigned long", "size"]`, splitting on the *last* space. */
type SplitLastWord<S extends string, Head extends string = ""> = S extends `${infer Word} ${infer Rest}` ? SplitLastWord<Rest, Head extends "" ? Word : `${Head} ${Word}`> : [Head, S];
/** A bare identifier — no type punctuation, so it can only be an argument name. */
type IsPlainIdentifier<S extends string> = S extends "" ? false : S extends `${string}${"<" | ">" | "(" | ")" | "?" | "," | "." | "[" | "]" | " "}${string}` ? false : true;
/** The primitives whose *own* spelling contains a space. */
type MultiWordPrimitive = "unsigned short" | "unsigned long" | "long long" | "unsigned long long" | "unrestricted float" | "unrestricted double";
/**
 * Drop a trailing argument name: `"USVString"` -> `"USVString"`.
 *
 * Has to be careful in three directions — `"unsigned long"` is a type whose
 * last word looks like a name, `"record<DOMString, DOMString>"` contains a
 * space that isn't a name boundary, and `"DOMString..."` has no name at all.
 */
type StripArgumentName<S extends string> = S extends MultiWordPrimitive ? S : SplitLastWord<S> extends [
    infer Head extends string,
    infer Last extends string
] ? Head extends "" ? S : IsPlainIdentifier<Last> extends true ? Balanced<Head> extends true ? Trim<Head> : S : S : S;
/** `"[EnforceRange] unsigned long x"` -> `"unsigned long x"` */
type StripExtendedAttributes<S extends string> = S extends `[${string}]${infer Rest}` ? Trim<Rest> : S;
/** `"boolean async = true"` -> `"boolean async"` */
type StripDefault<S extends string> = S extends `${infer T} = ${string}` ? Trim<T> : S;
type StripOptional<S extends string> = S extends `optional ${infer T}` ? Trim<T> : S;
type StripVariadic<S extends string> = S extends `${infer T}...` ? Trim<T> : S;
/**
 * Marker returned for a name that resolves to nothing. It's a distinct branded
 * type rather than `unknown` so a typo shows up in the tooltip instead of
 * silently widening.
 */
export interface IDLUnresolved<Name extends string> {
    readonly __idlUnresolved: Name;
}
/**
 * Which way a value is crossing the IDL boundary.
 *
 * WebIDL's ES type mapping is written for values coming *in* — an argument
 * being converted to an IDL type — and that's the direction `"in"` models. A
 * return type is checked the other way round: the member hands a value back,
 * and the declaration only has to *accept* what it produces. TypeScript spells
 * two of those outbound types more loosely than the spec does, so checking a
 * return against the inbound resolution rejects correct code:
 *
 *   - `undefined` is `void`. A method with no `return` types as `void`, and
 *     lib.dom writes `Promise<void>` where the IDL says `Promise<undefined>`
 *     (`Cache.add`, `Cache.put`, ...). `void` is not assignable to `undefined`.
 *   - `sequence<T>` is `readonly T[]`. The spec's sequence is a fresh mutable
 *     array, but a member is free to hand back a readonly view of one, and
 *     lib.dom does exactly that for `Cache.matchAll` and `Cache.keys`.
 *     `readonly T[]` is not assignable to `T[]`.
 *
 * Both differences are widenings — every `T[]` is a `readonly T[]`, every
 * `undefined` is a `void` — so `"out"` accepts everything `"in"` does and
 * nothing beyond those two shapes.
 *
 * One caveat comes with the `undefined` -> `void` mapping: TypeScript lets a
 * function returning anything satisfy a `=> void` constraint, so a top-level
 * `@Returns("undefined")` stops constraining the return type. That is the same
 * hole every `=> void` constraint has, and it only opens at the top level —
 * inside `Promise<...>` the type argument is checked exactly.
 */
type IDLDirection = "in" | "out";
/**
 * Resolve a WebIDL type string to the TypeScript type it denotes.
 *
 * ```ts
 * FromIDL<"ByteString">                  // string
 * FromIDL<"ByteString?">                 // string | null
 * FromIDL<"unsigned long long">          // number
 * FromIDL<"sequence<USVString>">         // string[]
 * FromIDL<"Promise<undefined>">          // Promise<undefined>
 * FromIDL<"record<DOMString, any>">      // Record<string, any>
 * FromIDL<"(DOMString or Blob)?">        // string | Blob | null
 * FromIDL<"FrozenArray<Element>">        // readonly Element[]
 * ```
 *
 * Pass `"out"` for a type in return position — see {@link IDLDirection}.
 *
 * ```ts
 * FromIDL<"Promise<undefined>", "out">        // Promise<void>
 * FromIDL<"Promise<sequence<Response>>", "out">  // Promise<readonly Response[]>
 * ```
 */
export type FromIDL<S extends string, D extends IDLDirection = "in"> = ResolveType<StripExtendedAttributes<Trim<S>>, D>;
type ResolveType<S extends string, D extends IDLDirection> = S extends `${infer Inner}?` ? ResolveType<Trim<Inner>, D> | null : S extends `(${infer Inner})` ? Balanced<Inner> extends true ? ResolveUnion<SplitUnionMembers<Trim<Inner>>, D> : IDLUnresolved<S> : S extends `sequence<${infer T}>` ? D extends "out" ? readonly FromIDL<T, D>[] : FromIDL<T, D>[] : S extends `FrozenArray<${infer T}>` ? readonly FromIDL<T, D>[] : S extends `ObservableArray<${infer T}>` ? FromIDL<T, D>[] : S extends `Promise<${infer T}>` ? Promise<FromIDL<T, D>> : S extends `record<${infer K},${infer V}>` ? Record<Extract<FromIDL<K>, PropertyKey>, FromIDL<V, D>> : ResolveName<S, D>;
/**
 * Split the inside of a union on top-level ` or `. Takes the leftmost ` or `
 * and only treats it as a separator once the accumulated left side is
 * balanced, otherwise it belongs to a nested type.
 */
type SplitUnionMembers<S extends string, Pending extends string = "", Acc extends readonly string[] = []> = S extends `${infer Head} or ${infer Rest}` ? Balanced<`${Pending}${Head}`> extends true ? SplitUnionMembers<Rest, "", [...Acc, `${Pending}${Head}`]> : SplitUnionMembers<Rest, `${Pending}${Head} or `, Acc> : [...Acc, `${Pending}${S}`];
/**
 * Whether `S` has a ` or ` at its own level — i.e. whether it is a union
 * written without its parentheses.
 *
 * Testing for ` or ` anywhere is not enough: `sequence<(Request or USVString)>`
 * is a perfectly parenthesized union nested inside a parameterized type, and
 * neither is checking for a leading `(`, which misses that same case.
 * {@link SplitUnionMembers} already knows how to tell a real separator from a
 * nested one, and it yields a single member exactly when there is none.
 */
type HasTopLevelUnion<S extends string> = SplitUnionMembers<S> extends readonly [string] ? false : true;
type ResolveUnion<M extends readonly string[], D extends IDLDirection> = M extends readonly [
    infer H extends string,
    ...infer R extends readonly string[]
] ? FromIDL<H, D> | ResolveUnion<R, D> : never;
/**
 * Resolve an identifier. Primitives, then the hand-maintained table, then the
 * global scope — an interface's IDL name is its interface object's name, so
 * `"HTMLIFrameElement"` finds `typeof HTMLIFrameElement` and unwraps to the
 * instance type.
 */
type ResolveName<S extends string, D extends IDLDirection> = S extends "undefined" | "void" ? D extends "out" ? void : undefined : S extends keyof IDLPrimitives ? IDLPrimitives[S] : S extends keyof IDLNamedTypes ? IDLNamedTypes[S] : S extends keyof GlobalThis ? InterfaceInstance<GlobalThis[S]> : IDLUnresolved<S>;
type InterfaceInstance<Ctor> = Ctor extends abstract new (...args: never) => infer I ? I : Ctor extends {
    prototype: infer P;
} ? P : Ctor;
/**
 * The names in `S` that don't resolve, or `never` if the whole string is
 * understood. Kept separate from {@link FromIDL} rather than sniffing the
 * result for {@link IDLUnresolved} — `FromIDL<"any">` is `any`, which absorbs
 * any such check.
 */
export type UnresolvedIDLNames<S extends string> = CheckType<StripExtendedAttributes<Trim<S>>>;
type CheckType<S extends string> = S extends `${infer Inner}?` ? CheckType<Trim<Inner>> : S extends `(${infer Inner})` ? Balanced<Inner> extends true ? CheckUnion<SplitUnionMembers<Trim<Inner>>> : S : S extends `sequence<${infer T}>` ? UnresolvedIDLNames<T> : S extends `FrozenArray<${infer T}>` ? UnresolvedIDLNames<T> : S extends `ObservableArray<${infer T}>` ? UnresolvedIDLNames<T> : S extends `Promise<${infer T}>` ? UnresolvedIDLNames<T> : S extends `record<${infer K},${infer V}>` ? UnresolvedIDLNames<K> | UnresolvedIDLNames<V> : S extends keyof IDLPrimitives | keyof IDLNamedTypes | keyof GlobalThis ? never : HasTopLevelUnion<S> extends true ? `${S}  <- a union needs parentheses: "(${S})"` : S;
type CheckUnion<M extends readonly string[]> = M extends readonly [
    infer H extends string,
    ...infer R extends readonly string[]
] ? UnresolvedIDLNames<H> | CheckUnion<R> : never;
/**
 * What a decorator factory returns when one of its IDL strings is garbage.
 * It has no call signature, so the decorator position reports
 * `This expression is not callable` and the tooltip names the bad type.
 */
export interface IDLTypeError<Name extends string> {
    readonly __unknownWebIDLType: Name;
}
/** `Decorator` when every name in `S` resolves, an {@link IDLTypeError} otherwise. */
type Checked<S extends string, Decorator> = [UnresolvedIDLNames<S>] extends [
    never
] ? Decorator : IDLTypeError<UnresolvedIDLNames<S>>;
/** As {@link Checked}, but over a whole argument list. */
type CheckedAll<A extends readonly string[], Decorator> = [
    UnresolvedIDLArgumentNames<A[number]>
] extends [never] ? Decorator : IDLTypeError<UnresolvedIDLArgumentNames<A[number]>>;
/** An argument declaration with `optional` and any extended attributes removed. */
type ArgumentBody<S extends string> = StripOptional<StripExtendedAttributes<Trim<S>>>;
/**
 * As {@link UnresolvedIDLNames}, but for a whole argument *declaration* rather
 * than a bare type — `@Arguments` is given things like `"optional DOMString"`
 * and `"USVString..."`, neither of which is a type.
 * {@link ArgumentType} reduces one to the type it declares.
 */
export type UnresolvedIDLArgumentNames<S extends string> = HasTopLevelUnion<ArgumentBody<S>> extends true ? `${ArgumentBody<S>}  <- a union needs parentheses: "(${ArgumentBody<S>})"` : UnresolvedIDLNames<ArgumentType<S>>;
/** `"optional [Clamp] unsigned long n = 0"` -> `"unsigned long"` */
export type ArgumentType<S extends string> = StripVariadic<StripArgumentName<StripDefault<StripExtendedAttributes<StripOptional<Trim<S>>>>>>;
type IsOptionalArg<S extends string> = StripExtendedAttributes<Trim<S>> extends `optional ${string}` ? true : false;
type IsVariadicArg<S extends string> = StripArgumentName<StripDefault<StripExtendedAttributes<StripOptional<Trim<S>>>>> extends `${string}...` ? true : false;
/**
 * Turn a list of WebIDL argument declarations into a TS parameter tuple.
 *
 * Argument names and defaults are tolerated so a declaration can be pasted
 * straight out of a spec, but neither is read — the name is discarded, and a
 * default only marks the argument optional, which `optional` already did. By
 * convention call sites write neither: the name lives on the method parameter
 * and the default lives in the method signature, where they actually do
 * something.
 *
 * ```ts
 * IDLArguments<["ByteString", "USVString"]>
 * //   [string, string]
 * IDLArguments<["ByteString", "USVString", "optional boolean"]>
 * //   [string, string, (boolean | undefined)?]
 * IDLArguments<["USVString... urls"]>
 * //   string[]
 * ```
 *
 * WebIDL forbids a required argument after an optional one, so once an
 * `optional` is seen the whole remaining tail is optional — which is exactly
 * `Partial` over the mapped tail.
 */
export type IDLArguments<A extends readonly string[]> = A extends readonly [
    infer H extends string,
    ...infer R extends readonly string[]
] ? IsVariadicArg<H> extends true ? FromIDL<ArgumentType<H>>[] : IsOptionalArg<H> extends true ? Partial<MapArguments<A>> : [FromIDL<ArgumentType<H>>, ...IDLArguments<R>] : [];
type MapArguments<A extends readonly string[]> = {
    -readonly [K in keyof A]: FromIDL<ArgumentType<Extract<A[K], string>>>;
};
/**
 * The IDL a member declared about itself, recorded for whatever installs the
 * interceptor — argument coercion, overload dispatch, arity errors.
 */
export type IDLMemberSignature = {
    /** one entry per declared argument, verbatim */
    arguments?: readonly string[];
    /** operation return type */
    returns?: string;
    /** attribute type */
    type?: string;
    /** this member is the interface's constructor, whatever it is named */
    construct?: boolean;
};
/**
 * The IDL declared on `fn` by the decorators above, if any. `fn` is the raw
 * method / getter / setter off the interceptor's prototype — read it out of a
 * property descriptor, not off the instance.
 */
export declare function idlSignature(fn: AnyFunction): IDLMemberSignature | undefined;
/**
 * Mark a static member as the interface's constructor, and declare the
 * constructor's argument types. This is {@link Arguments} plus the tag — a
 * constructor never wants one without the other.
 *
 * A class body can only have one `constructor`, and TypeScript refuses to
 * decorate it (TS1206: decorators are not valid here), which is why the
 * constructor is declared as an ordinary static and tagged instead. The name
 * is arbitrary — `Intercept` finds it by the tag and installs it as a construct
 * trap on the interface object rather than as a member on the prototype.
 *
 * It has to be `static` so `this` types as the class constructor, which is what
 * makes `new this(...)` typecheck. At runtime `this` is the *native*
 * constructor, so `new this(...)` reaches the real one without going back
 * through the proxy.
 *
 * ```ts
 * @Constructor("optional DOMString")
 * static konstructor(src?: string) {
 *   return new this(client.rewriteUrl(src));
 * }
 * ```
 *
 * Returning nothing constructs normally with the arguments as coerced here,
 * which is usually what you want once they've been checked.
 */
export declare function Constructor<const A extends readonly string[]>(...types: A): CheckedAll<A, <This, Value extends (...args: IDLArguments<A>) => any>(value: Value, context: ClassMethodDecoratorContext<This, Value>) => void>;
/** Whether `fn` was tagged {@link Constructor}. */
export declare function isConstructorMember(fn: unknown): boolean;
/**
 * Declare an operation's argument types.
 *
 * ```ts
 * @Arguments("ByteString", "USVString")
 * override open(method, url) { ... }
 * ```
 *
 * Constrains the decorated method to accept {@link IDLArguments} of what was
 * declared, so the declaration can't drift from the signature `Interceptor`
 * inherited from the real interface.
 */
export declare function Arguments<const A extends readonly string[]>(...types: A): CheckedAll<A, <This, Value extends (...args: IDLArguments<A>) => any>(value: Value, context: ClassMethodDecoratorContext<This, Value>) => void>;
/**
 * Declare an operation's return type.
 *
 * ```ts
 * @Returns("ByteString?")
 * override getResponseHeader(name) { ... }
 * ```
 *
 * The declared type only has to *accept* what the member returns, so it is
 * resolved in the `"out"` direction — see {@link IDLDirection}.
 */
export declare function Returns<const S extends string>(type: S): Checked<S, <This, Value extends (...args: never) => FromIDL<S, "out">>(value: Value, context: ClassMethodDecoratorContext<This, Value>) => void>;
/**
 * Declare an attribute's type. Goes on the getter, the setter, or both.
 *
 * ```ts
 * @Type("USVString")
 * override get responseURL() { ... }
 * ```
 */
export declare function Type<const S extends string>(type: S): Checked<S, {
    <This, Value extends FromIDL<S>>(value: (this: This) => Value, context: ClassGetterDecoratorContext<This, Value>): void;
    <This, Value extends FromIDL<S>>(value: (this: This, value: Value) => void, context: ClassSetterDecoratorContext<This, Value>): void;
}>;
/**
 * Coerces `args` in place and returns whether they satisfy the declared IDL.
 *
 * `false` delegates a rejection to the native, retaining any converted
 * arguments. Composite conversions throw instead: retrying the original
 * iterable or record would run page code again and could succeed on retry.
 */
export type IDLValidator = (args: unknown[]) => boolean;
/** Just the slice of `SingletonBox` needed to brand-check interface arguments. */
export type IDLBrandChecker = {
    ctors: Record<string, unknown>;
    instanceof(value: unknown, name: string): boolean;
};
/**
 * Compile a declared IDL argument list into a validator.
 *
 * Compile once when the member is installed, never per call — the result
 * closes over a prebuilt array of coercers, but building it parses IDL.
 *
 * ```ts
 * const validate = compileIDLValidator(client.box, [
 *   "ByteString",
 *   "USVString",
 *   "optional boolean async = true",
 * ]);
 * if (!validate(args)) return Function_apply(native, that, args);
 * ```
 */
export declare function compileIDLValidator(box: IDLBrandChecker, idl: readonly string[]): IDLValidator;
/**
 * The validator for one interceptor member, or `undefined` if it declared no
 * IDL. Pass `setter` for the write half of an attribute, whose single argument
 * is the attribute's own `@Type`.
 */
export declare function memberValidator(box: IDLBrandChecker, fn: AnyFunction | undefined, setter?: boolean): IDLValidator | undefined;
/**
 * https://webidl.spec.whatwg.org/#abstract-opdef-converttoint, the `[Clamp]`
 * branch: ToNumber, NaN to +0, pin to the type's range, then round to the
 * nearest integer - choosing the *even* one on an exact half, which is not
 * what `Math.round` does.
 */
export declare function clampToIDLInteger(value: unknown, bounds: [number, number]): number;
/** https://webidl.spec.whatwg.org/#es-DOMString */
export declare function idlDOMString(value: unknown): string;
/** https://webidl.spec.whatwg.org/#es-USVString */
export declare function idlUSVString(value: unknown): string;
/** https://webidl.spec.whatwg.org/#es-boolean */
export declare function idlBoolean(value: unknown): boolean;
/**
 * https://webidl.spec.whatwg.org/#es-double — `double` is restricted, so a
 * non-finite value is a TypeError rather than a NaN. `DOMHighResTimeStamp` is
 * a typedef for it.
 */
export declare function idlDouble(value: unknown): number;
/** https://webidl.spec.whatwg.org/#es-enumeration */
export declare function idlEnum<T extends string>(value: unknown, values: readonly T[], name: string): T;
/**
 * https://webidl.spec.whatwg.org/#es-dictionary — undefined and null are both
 * the empty dictionary, anything else non-object is a TypeError. The members
 * themselves are still raw; convert each one with the helpers above.
 */
export declare function idlDictionary(value: unknown, name: string): Record<string, unknown>;
/** One member's declaration: the same grammar `@Arguments` takes, plus `required`. */
type StripRequired<S extends string> = S extends `required ${infer T}` ? Trim<T> : S;
/** A member is present in the result if it is required or has a default. */
type IsRequiredMember<S extends string> = Trim<S> extends `required ${string}` ? true : Trim<S> extends `${string} = ${string}` ? true : false;
type MemberType<S extends string> = FromIDL<StripDefault<StripRequired<StripExtendedAttributes<Trim<S>>>>>;
/** `{ [K]: T }` for the members that always come back, `{ [K]?: T }` for the rest. */
export type IDLDictionaryOf<M extends Record<string, string>> = {
    [K in keyof M as IsRequiredMember<M[K]> extends true ? K : never]: MemberType<M[K]>;
} & {
    [K in keyof M as IsRequiredMember<M[K]> extends true ? never : K]?: MemberType<M[K]>;
};
/**
 * Build a reader for one dictionary from its members, written in the same IDL
 * the decorators take.
 *
 * ```ts
 * const readWorkerOptions = dictionaryReader("WorkerOptions", {
 *   credentials: `RequestCredentials = "same-origin"`,
 *   name: `DOMString = ""`,
 *   type: `WorkerType = "classic"`,
 * });
 * ```
 *
 * Why a reader rather than passing the object to the native: every member is a
 * page-controlled getter, so a body that peeks at one and then hands the *same
 * object* onward runs that getter twice, and the second run can answer
 * something other than what the body decided on. See the note above
 * {@link idlDictionary}.
 *
 * What the generator buys over writing that out by hand is the *order*. WebIDL
 * converts members lexicographically by name, and a hand-written reader has to
 * be kept in that order by whoever edits it - get it wrong and page getters run
 * in a sequence a browser would never produce, which is the exact thing reading
 * once was for. The keys are sorted here, at install time, so it stops being
 * something a reviewer has to check.
 *
 * An inherited dictionary's members are passed as `inherited`, and are read
 * first: WebIDL converts a parent's members, in their own sorted order, before
 * any of the child's. Sorting the two together would read a child's
 * `targetOrigin` before its parent's `transfer`.
 * https://webidl.spec.whatwg.org/#es-dictionary
 */
export declare function dictionaryReader<const M extends Record<string, string>, const P extends Record<string, string> = Record<never, string>>(name: string, members: M, inherited?: P): (value: unknown) => IDLDictionaryOf<P & M>;
/**
 * One member of a {@link dictionaryReaderOf}: its IDL, as for
 * {@link dictionaryReader}, or the conversion itself, for a type written out
 * by hand - a union the generic conversion cannot tell apart, a nested
 * dictionary. A conversion is handed the member as read, and never undefined.
 */
export type IDLMember = string | ((value: unknown) => unknown);
/**
 * {@link dictionaryReader} for a dictionary that is handed on to the native
 * once converted, rather than consumed here: its members may be interfaces,
 * brand-checked through `box`, or conversions of their own. Untyped, since a
 * member's type is only known at run time.
 *
 * What it returns has no prototype, and only the members that were present,
 * so a native converting it again finds nothing of the page's - not even on
 * `Object.prototype`, where an absent member would otherwise be looked up.
 */
export declare function dictionaryReaderOf(name: string, members: Record<string, IDLMember>, box: IDLBrandChecker): (value: unknown) => Record<string, unknown>;
/**
 * The conversion for one IDL type, for a member that has to run it itself -
 * one with overloads, say, which `@Arguments` cannot describe. Brand checks
 * are out of reach here, so this is for primitives, strings and sequences of
 * them. A failure is a real TypeError, as in a {@link dictionaryReader}.
 */
export declare function idlConverter(type: string, message: string): (value: unknown) => unknown;
/**
 * Whether `value` takes the buffer branch of a union like
 * `(DOMString or BinaryData)`.
 *
 * The discrimination is on internal slots, and `instanceof` does not test those.
 * A prototype is settable, so
 *
 *     Object.setPrototypeOf({ toString: () => "url(...)" }, ArrayBuffer.prototype)
 *
 * satisfies an instanceof check while the binding still sends it down the
 * string member and runs that toString. Skipping a rewrite on the strength of
 * an instanceof and then handing the value to the native is therefore a bypass
 * rather than a missed optimisation - the native produces the page's string and
 * uses it unrewritten. Reading the slots cannot be spoofed that way.
 *
 * A SharedArrayBuffer answers true here even though `BinaryData` rejects it.
 * That is deliberate: it carries [[ArrayBufferData]], so the union sends it to
 * the buffer member and the conversion *there* is what throws. Answering false
 * would stringify it instead, and the page would see a parse error from
 * "[object SharedArrayBuffer]" rather than the TypeError it is owed.
 * https://webidl.spec.whatwg.org/#es-union
 */
export declare function idlIsBufferSource(value: unknown): boolean;
export {};
