import assert from "node:assert/strict";
import test from "node:test";
import {
  Validate,
  getValidationSchemas,
  type ValidationSchema,
  type ValidationIssue,
} from "mostardajs";
import { bindSource } from "../../dist/core/binding/validation.js";

const count: ValidationSchema<number> = {
  "~standard": {
    version: 1,
    vendor: "test",
    validate: (value) =>
      typeof value === "string" && /^\d+$/.test(value)
        ? { value: Number(value) }
        : { issues: [{ message: String(value) }] },
  },
};
class Filters {
  @Validate(count) page!: number;
  @Validate<string>({
    "~standard": {
      version: 1,
      vendor: "test",
      validate: async (value) => ({ value: String(value ?? "default") }),
    },
  })
  label!: string;
  @Validate<string | undefined>({
    "~standard": {
      version: 1,
      vendor: "test",
      validate: (value) => ({
        value: value === undefined ? undefined : String(value),
      }),
    },
  })
  search?: string;
  limit = 10;
}

test("field schemas transform values, handle missing keys and retain class defaults", async () => {
  const issues: ValidationIssue[] = [];
  const result = await bindSource(Filters, "query", { page: "2" }, issues);
  assert.ok(result instanceof Filters);
  assert.equal(result.page, 2);
  assert.equal(result.label, "default");
  assert.equal(result.search, undefined);
  assert.equal(result.limit, 10);
  assert.equal(getValidationSchemas(result).get("page"), count);
  assert.deepEqual(issues, []);
});

test("rejects unknown and prototype keys, invalid scalars and non-object DTO inputs without leaking values", async () => {
  for (const raw of [
    null,
    undefined,
    [],
    1,
    new Uint8Array(),
    {},
    { page: ["1", "2"] },
    { page: "secret" },
    { page: "1", secret: 2 },
    JSON.parse('{"page":"1","__proto__":{"secret":1}}'),
  ]) {
    const issues: ValidationIssue[] = [];
    await bindSource(Filters, "query", raw, issues);
    assert.ok(issues.length);
    assert.doesNotMatch(JSON.stringify(issues), /secret|__proto__/);
  }
});

test("whole schemas control unknown keys, defaults and output, exceptions propagate", async () => {
  const issues: ValidationIssue[] = [];
  const schema: ValidationSchema = {
    "~standard": {
      version: 1,
      vendor: "test",
      validate: async (value) => ({ value: value ?? 42 }),
    },
  };
  assert.deepEqual(await bindSource(schema, "body", { extra: 1 }, issues), {
    extra: 1,
  });
  assert.equal(await bindSource(schema, "body", undefined, issues), 42);
  assert.deepEqual(issues, []);
  await assert.rejects(
    bindSource(
      {
        "~standard": {
          version: 1,
          vendor: "test",
          validate: async () => {
            throw Error("internal");
          },
        },
      },
      "body",
      {},
      issues,
    ),
    /internal/,
  );
});

test("registered fields remain required even when no own field is emitted", async () => {
  class Sparse {
    @Validate(count) page?: number;
    constructor() {
      delete this.page;
    }
  }
  const issues: ValidationIssue[] = [];
  await bindSource(Sparse, "query", {}, issues);
  assert.deepEqual(
    issues.map((issue) => issue.path),
    [["page"]],
  );
  const result = await bindSource(Sparse, "query", { page: "5" }, []);
  assert.deepEqual({ ...(result as Sparse) }, { page: 5 });
});

test("omitted optional fields stay absent and validated defaults and explicit null survive", async () => {
  class Profile {
    @Validate<string | null | undefined>({
      "~standard": {
        version: 1,
        vendor: "test",
        validate: async (raw) => ({
          value: raw == null ? raw : String(raw).trim(),
        }),
      },
    })
    nickname?: string | null;

    @Validate<string>({
      "~standard": {
        version: 1,
        vendor: "test",
        validate: async (raw) => ({
          value: String(raw ?? "schema").toUpperCase(),
        }),
      },
    })
    role = "reader";
  }

  const issues: ValidationIssue[] = [];
  const missing = await bindSource(Profile, "body", {}, issues);
  assert.ok(missing instanceof Profile);
  assert.equal("nickname" in missing, false);
  assert.equal(missing.role, "READER");
  for (const nickname of [null, " Ada "]) {
    const given = await bindSource(Profile, "body", { nickname }, issues);
    assert.ok(given instanceof Profile);
    assert.equal(given.nickname, nickname === null ? null : "Ada");
  }
  assert.deepEqual(issues, []);
});
