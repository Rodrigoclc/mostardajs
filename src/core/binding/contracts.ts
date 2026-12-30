// Structural subset of Standard Schema v1. Validators remain application dependencies.
export interface ValidationSchema<Output = unknown> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly types?: { readonly output: Output } | undefined;
    readonly validate: (
      value: unknown,
    ) => SchemaResult<Output> | Promise<SchemaResult<Output>>;
  };
}

type SchemaResult<T> =
  | { readonly value: T; readonly issues?: undefined }
  | { readonly issues: readonly { readonly message: string }[] };

export type Dto = new () => object;
export type InputContract = Dto | ValidationSchema;
export type RequestSource = "params" | "query" | "body";
export type RequestMap = Readonly<
  Partial<Record<RequestSource, InputContract>>
>;
export type RequestDeclaration = InputContract | RequestMap;

export type Input<T extends RequestDeclaration> =
  T extends ValidationSchema<infer Output>
    ? Output
    : T extends Dto
      ? InstanceType<T>
      : { [K in keyof T]: T[K] extends InputContract ? Input<T[K]> : never };

export function isSchema(value: unknown): value is ValidationSchema {
  if (
    !value ||
    (typeof value !== "object" && typeof value !== "function") ||
    !("~standard" in value)
  )
    return false;
  const spec = value["~standard"] as ValidationSchema["~standard"] | undefined;
  return spec?.version === 1 && typeof spec.validate === "function";
}

export function defineRequest<const M extends RequestMap>(
  sources: M &
    Record<Exclude<keyof M, RequestSource>, never> &
    (keyof M extends never ? never : unknown),
): Readonly<M> {
  const entries = Object.entries(sources);
  if (
    !entries.length ||
    entries.some(
      ([key, value]) =>
        !["params", "query", "body"].includes(key) ||
        (typeof value !== "function" && !isSchema(value)),
    )
  ) {
    throw new TypeError(
      "Expected a non-empty map of params, query or body contracts.",
    );
  }
  return Object.freeze({ ...sources });
}
