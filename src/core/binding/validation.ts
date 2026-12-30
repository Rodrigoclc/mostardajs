import {
  isSchema,
  type Dto,
  type InputContract,
  type RequestSource,
  type ValidationSchema,
} from "./contracts.js";

const fields = new WeakMap<object, Map<string, ValidationSchema>>();

// Only registration probes use accessors. A standard class field definition
// replaces the inherited marker even if it repeats the exact same value.
const probes = new WeakMap<object, Map<string, () => unknown>>();

export function checkDto(DtoClass: Dto): void {
  class Probe extends DtoClass {}
  const markers = new Map<string, () => unknown>();
  probes.set(Probe.prototype, markers);
  const instance = new Probe();
  for (const [key, get] of markers) {
    if (Object.getOwnPropertyDescriptor(instance, key)?.get !== get) {
      throw new TypeError(
        `${DtoClass.name}.${key} overrides a validated field without @Validate.`,
      );
    }
  }
}

function markField(
  instance: object,
  key: string,
  markers: Map<string, () => unknown>,
) {
  // Two initializers for the same declaration see the same marker. A new
  // field declaration replaces it before its own initializers execute.
  const previous = markers.get(key);
  if (
    previous &&
    Object.getOwnPropertyDescriptor(instance, key)?.get === previous
  ) {
    throw new TypeError(`Duplicate @Validate on field ${key}.`);
  }
  let value: unknown = Reflect.get(instance, key);
  const get = () => value;
  Object.defineProperty(instance, key, {
    enumerable: true,
    configurable: true,
    get,
    set(next) {
      value = next;
    },
  });
  markers.set(key, get);
}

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
      const markers = probes.get(Object.getPrototypeOf(this));
      if (markers) markField(this, key, markers);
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
  if (Object.keys(raw).some((key) => !validators?.has(key))) {
    issues.push(issue(source));
  }
  for (const [key, schema] of validators ?? []) {
    const supplied = Object.hasOwn(raw, key);
    const input = supplied
      ? raw[key]
      : Object.hasOwn(instance, key)
        ? Reflect.get(instance, key)
        : undefined;
    const value = await validate(schema, input, source, issues, [key]);
    if (!supplied && value === undefined) {
      // ES2022 emits optional fields as own properties initialized to undefined.
      Reflect.deleteProperty(instance, key);
      continue;
    }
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
