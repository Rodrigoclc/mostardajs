import assert from "node:assert/strict";
import test from "node:test";

import {
  ApiController,
  defineRequest,
  Controller,
  Get,
  Head,
  Delete,
  Post,
  Put,
  Patch,
  Options,
  registerControllers,
  Router,
  Validate,
  type Input,
  type RequestContext,
} from "mostardajs";

test("request maps snapshot their sources and reject invalid declarations", () => {
  class Body {}
  const input = { body: Body };
  const map = defineRequest(input);
  assert.notEqual(input, map);
  assert.equal(map.body, Body);
  assert.ok(Object.isFrozen(map));
  for (const invalid of [{}, { extra: Body }, { query: 2 }]) {
    assert.throws(
      () => Reflect.apply(defineRequest, undefined, [invalid]),
      TypeError,
    );
  }
});

class Data {
  @Validate({
    "~standard": {
      version: 1,
      vendor: "fixture",
      validate: (raw) =>
        typeof raw === "string"
          ? { value: raw }
          : { issues: [{ message: "Expected a string" }] },
    },
  })
  name!: string;
}
class Params {
  @Validate({
    "~standard": {
      version: 1,
      vendor: "fixture",
      validate: (raw) =>
        typeof raw === "string" && /^\d+$/.test(raw)
          ? { value: Number(raw) }
          : { issues: [{ message: String(raw) }] },
    },
  })
  id!: number;
}
const combined = defineRequest({ query: Data, body: Data });
@ApiController()
class Actions extends Controller {
  calls = 0;

  @Get(Data)
  @Head(Data)
  @Delete(Data)
  @Options(Data)
  @Post(Data)
  @Put(Data)
  @Patch(Data)
  direct(dto: Data) {
    this.calls++;
    assert.ok(dto instanceof Data);
    return this.ok(dto.name);
  }

  @Post("/override", { query: Data })
  override(input: { query: Data }) {
    return this.ok(input);
  }

  @Get("/{id}", { params: Params })
  params(input: { params: Params }) {
    return this.ok(input);
  }

  @Post("/mixed", combined)
  @Post("/reordered", { body: Data, query: Data })
  mixed(input: Input<typeof combined>) {
    return this.ok(input);
  }

  @Post("/old")
  old(input: RequestContext<Data>) {
    return this.ok([input.query.name, input.body?.name]);
  }
}

const request = {
  path: "/",
  method: "POST",
  headers: { "content-type": "application/json" },
  query: { name: "url" },
  body: new TextEncoder().encode('{"name":"body"}'),
};
test("direct inputs follow each HTTP verb and retain the controller instance", async () => {
  const actions = new Actions();
  const router = registerControllers(new Router(), actions);
  for (const method of [
    "GET",
    "HEAD",
    "DELETE",
    "OPTIONS",
    "POST",
    "PUT",
    "PATCH",
  ]) {
    const response = await router.handle({ ...request, method });
    assert.equal(
      response.body,
      ["POST", "PUT", "PATCH"].includes(method) ? "body" : "url",
      method,
    );
  }
  assert.equal(actions.calls, 7);
  assert.equal(router.match("POST", "/")?.route.binding?.sources.body, Data);
  assert.equal(router.match("GET", "/")?.route.binding?.direct, "query");
});

test("maps preserve one or many named sources regardless of order and override defaults", async () => {
  const router = registerControllers(new Router(), new Actions());
  for (const path of ["/mixed", "/reordered"]) {
    const result = await router.handle({ ...request, path });
    assert.deepEqual(JSON.parse(String(result.body)), {
      body: { name: "body" },
      query: { name: "url" },
    });
  }
  const one = await router.handle({ ...request, path: "/override" });
  assert.deepEqual(JSON.parse(String(one.body)), { query: { name: "url" } });
  const route = await router.handle({
    ...request,
    path: "/42",
    method: "GET",
    query: { id: "99" },
  });
  assert.deepEqual(JSON.parse(String(route.body)), { params: { id: 42 } });
  const old = await router.handle({ ...request, path: "/old" });
  assert.equal(old.body, '["url","body"]');
});

test("invalid input stops invocation without echoing request data", async () => {
  const actions = new Actions();
  const router = registerControllers(new Router(), actions);
  const result = await router.handle({
    ...request,
    body: new TextEncoder().encode('{"secret":true}'),
  });
  assert.equal(result.statusCode, 422);
  assert.equal(actions.calls, 0);
  assert.doesNotMatch(String(result.body), /secret/);
  const bad = await router.handle({
    ...request,
    method: "GET",
    path: "/secret",
  });
  assert.equal(bad.statusCode, 422);
  assert.deepEqual(JSON.parse(String(bad.body)).error.issues, [
    { source: "params", path: ["id"], message: "Invalid value." },
  ]);
});

test("class binding rejects internal fields and preserves their initializers", async () => {
  class CreateUser extends Data {
    isAdmin = false;
  }

  @ApiController()
  class Users extends Controller {
    calls = 0;

    @Post(CreateUser)
    create(dto: CreateUser) {
      this.calls++;
      return this.created({ name: dto.name, isAdmin: dto.isAdmin });
    }
  }

  const users = new Users();
  const router = registerControllers(new Router(), users);
  const rejected = await router.handle({
    ...request,
    body: new TextEncoder().encode('{"name":"Ada","isAdmin":true}'),
  });
  assert.equal(rejected.statusCode, 422);
  assert.equal(users.calls, 0);
  assert.deepEqual(JSON.parse(String(rejected.body)).error.issues, [
    { source: "body", path: [], message: "Invalid value." },
  ]);

  const accepted = await router.handle(request);
  assert.equal(accepted.statusCode, 201);
  assert.equal(users.calls, 1);
  assert.deepEqual(JSON.parse(String(accepted.body)), {
    name: "body",
    isAdmin: false,
  });
});
