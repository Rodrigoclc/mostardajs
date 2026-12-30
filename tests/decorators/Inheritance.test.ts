import assert from "node:assert/strict";
import test from "node:test";
import {
  ApiController,
  Controller,
  Post,
  Router,
  Validate,
  getValidationSchemas,
  registerControllers,
  type ValidationSchema,
} from "mostardajs";

const flag: ValidationSchema<boolean> = {
  "~standard": {
    version: 1,
    vendor: "test",
    validate: (raw) =>
      typeof raw === "boolean"
        ? { value: raw }
        : { issues: [{ message: "Expected boolean" }] },
  },
};

class Base {
  @Validate(flag) isAdmin = false;
}

class Child extends Base {}
class Narrow extends Child {
  override isAdmin: false = false;
}
class Changed extends Base {
  override isAdmin = true;
}

function register(dto: new () => Base) {
  @ApiController()
  class Users extends Controller {
    @Post(dto)
    create(input: Base) {
      return this.ok({ admin: input.isAdmin });
    }
  }
  return registerControllers(new Router(), new Users());
}

function send(router: Router, isAdmin: unknown) {
  return router.handle({
    method: "POST",
    path: "/",
    headers: { "content-type": "application/json" },
    query: {},
    body: new TextEncoder().encode(JSON.stringify({ isAdmin })),
  });
}

test("registration rejects emitted undecorated overrides even with identical initial values", () => {
  for (const dto of [Narrow, Changed]) {
    assert.throws(() => register(dto), /isAdmin.*@Validate/);
  }
});

test("untouched inherited validators still bind and validate", async () => {
  const router = register(Child);
  assert.equal((await send(router, true)).body, '{"admin":true}');
  assert.equal((await send(router, "true")).statusCode, 422);
});

const disabledOnly: ValidationSchema<false> = {
  "~standard": {
    version: 1,
    vendor: "test",
    validate: async (raw) =>
      raw === "disabled"
        ? { value: false }
        : { issues: [{ message: "Expected disabled" }] },
  },
};
class Restricted extends Child {
  @Validate(disabledOnly) override isAdmin: false = false;
}

test("the most derived field validator replaces its inherited validator", async () => {
  const router = register(Restricted);
  assert.equal(
    getValidationSchemas(new Restricted()).get("isAdmin"),
    disabledOnly,
  );
  assert.equal((await send(router, "disabled")).body, '{"admin":false}');
  assert.equal((await send(router, true)).statusCode, 422);
  assert.equal(getValidationSchemas(new Child()).get("isAdmin"), flag);
  class Undecorated extends Restricted {
    override isAdmin: false = false;
  }
  assert.throws(() => register(Undecorated), /isAdmin.*@Validate/);
});

test("two validators on the same declaration fail during registration", () => {
  class Duplicate extends Base {
    @Validate(flag)
    @Validate(flag)
    override isAdmin = false;
  }
  assert.throws(() => register(Duplicate), /Duplicate @Validate.*isAdmin/);
});
