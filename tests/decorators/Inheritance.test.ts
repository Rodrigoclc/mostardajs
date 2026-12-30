import assert from "node:assert/strict";
import test from "node:test";
import {
  ApiController,
  Controller,
  Post,
  Router,
  Validate,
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
