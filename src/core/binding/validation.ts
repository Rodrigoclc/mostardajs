import {
  isSchema,
  type Dto,
  type InputContract,
  type RequestSource,
  type ValidationSchema,
} from "./contracts.js";

const fields = new WeakMap<object, Map<string, ValidationSchema>>();

export function Validate<T>(schema: ValidationSchema<T>) {
  if (!isSchema(schema))
    throw new TypeError("Expected a Standard Schema v1 validator.");
  return function <This extends object, Value>(
    _: undefined,
    context: ClassFieldDecoratorContext<This, Value> &
      ([T] extends [Value] ? unknown : never),
  ): void {
    const key = context.name;
    if (context.private || context.static || typeof key !== "string") {
      throw new TypeError(
        "@Validate requires a public instance field with a string key.",
      );
    }
    context.addInitializer(function () {
      let validators = fields.get(this);
      if (!validators) {
        validators = new Map();
        fields.set(this, validators);
      }
      if (validators.has(key))
        throw new TypeError("Duplicate @Validate on a field.");
      validators.set(key, schema);
    });
  };
}

// Field initializers run on each instance, even without Symbol.metadata.
export function getValidationSchemas(
  instance: object,
): ReadonlyMap<string, ValidationSchema> {
  return new Map(fields.get(instance));
}

export interface ValidationIssue {
  readonly source: RequestSource;
  readonly path: readonly string[];
  readonly message: string;
}

function issue(source: RequestSource, path: string[] = []): ValidationIssue {
  // Vendor messages, dynamic keys and nested paths can contain user input.
  return { source, path, message: "Invalid value." };
}

async function validate(
  schema: ValidationSchema,
  value: unknown,
  source: RequestSource,
  issues: ValidationIssue[],
  path: string[],
) {
  const result = await schema["~standard"].validate(value);
  if (result.issues) {
    issues.push(issue(source, path));
    return undefined;
  }
  if (!("value" in result)) throw new TypeError("Invalid schema result.");
  return result.value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

async function bindClass(
  DtoClass: Dto,
  source: RequestSource,
  raw: unknown,
  issues: ValidationIssue[],
) {
  if (!isRecord(raw)) {
    issues.push(issue(source));
    return;
  }
  const instance = new DtoClass();
  const validators = fields.get(instance);
  // Some emitters omit uninitialized fields. A registered validator must
  // still run, especially for required fields absent from the request.
  const keys = new Set(Object.keys(instance));
  for (const key of validators?.keys() ?? []) keys.add(key);
  if (Object.keys(raw).some((key) => !keys.has(key))) {
    issues.push(issue(source));
  }
  for (const key of keys) {
    const schema = validators?.get(key);
    const present = Object.hasOwn(raw, key);
    if (!present && !schema) continue;
    const input = present
      ? raw[key]
      : Object.hasOwn(instance, key)
        ? Reflect.get(instance, key)
        : undefined;
    const value = schema
      ? await validate(schema, input, source, issues, [key])
      : input;
    Object.defineProperty(instance, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return instance;
}

export async function bindSource(
  contract: InputContract,
  source: RequestSource,
  raw: unknown,
  issues: ValidationIssue[],
): Promise<unknown> {
  return isSchema(contract)
    ? validate(contract, raw, source, issues, [])
    : bindClass(contract, source, raw, issues);
}
