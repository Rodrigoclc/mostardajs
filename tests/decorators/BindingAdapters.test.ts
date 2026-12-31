import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";
import test from "node:test";
import {
  ApiController,
  Controller,
  Mostarda,
  Post,
  Router,
  Validate,
  defineRequest,
  registerControllers,
  type Input,
  type ValidationSchema,
} from "mostardajs";
import { toLambdaHandler } from "mostardajs/lambda";
import { NodeHttpAdapter, serve } from "mostardajs/node";

const secret = "private-sentinel";
class Query {
  @Validate({
    "~standard": {
      version: 1,
      vendor: "test",
      validate: (raw: unknown) =>
        typeof raw === "string" && /^\d+$/.test(raw)
          ? { value: Number(raw) }
          : { issues: [{ message: String(raw) }] },
    },
  })
  page!: number;
}

const body = {
  "~standard": {
    version: 1,
    vendor: "test",
    async validate(raw: unknown) {
      if (raw === "throw") throw new Error(secret);
      if (raw === undefined) return { value: "default" };
      if (
        raw &&
        typeof raw === "object" &&
        "name" in raw &&
        typeof raw.name === "string"
      ) {
        return { value: raw.name.toUpperCase() };
      }
      return { issues: [{ message: secret, path: [secret, { key: secret }] }] };
    },
  },
} satisfies ValidationSchema<string>;

const contract = defineRequest({ body, query: Query });
@ApiController("/users")
class Users extends Controller {
  calls = 0;
  @Post(contract)
  create(input: Input<typeof contract>) {
    this.calls++;
    return this.created({ name: input.body, page: input.query.page });
  }
}

async function availablePort() {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  await once(probe, "close");
  assert.ok(address && typeof address !== "string");
  return address.port;
}

test("Node and Lambda agree on transformed inputs, validation, parsing and internal errors", async (t) => {
  const users = new Users();
  const router = registerControllers(new Router({ maxBodyBytes: 64 }), users);
  const lambda = toLambdaHandler(router.handle);
  const port = await availablePort();
  const server = await new NodeHttpAdapter().listen(port, router.handle);
  t.after(() => server.close());
  const headers = { "content-type": "application/json" };
  for (const [query, raw, status] of [
    ["page=3", '{"name":"Ada","ignored":1}', 201],
    ["page=3", "", 201],
    ["page=3", JSON.stringify(secret), 422],
    ["page=3&page=4", '{"name":"Ada"}', 422],
    ["page=" + secret, JSON.stringify(secret), 422],
    ["page=bad", "{", 400],
    ["page=bad", "x".repeat(65), 413],
    ["page=3", '"throw"', 500],
  ] as const) {
    const before = users.calls;
    const response = await fetch(`http://127.0.0.1:${port}/users?${query}`, {
      method: "POST",
      headers,
      body: raw,
    });
    const result = await lambda({
      rawPath: "/users",
      rawQueryString: query,
      headers,
      body: raw,
      requestContext: { http: { method: "POST" } },
    });
    const text = await response.text();
    assert.equal(response.status, status, text);
    assert.equal(result.statusCode, status);
    assert.equal(text, result.body);
    assert.doesNotMatch(text, /private-sentinel/);
    assert.equal(users.calls - before, status === 201 ? 2 : 0);
    const parsed = JSON.parse(text);
    if (status === 201)
      assert.deepEqual(parsed, { name: raw ? "ADA" : "default", page: 3 });
    if (status === 422) {
      assert.equal(parsed.error.code, "VALIDATION_ERROR");
      const expected = [];
      if (query !== "page=3")
        expected.push({
          source: "query",
          path: ["page"],
          message: "Invalid value.",
        });
      if (raw.includes(secret))
        expected.push({ source: "body", path: [], message: "Invalid value." });
      assert.deepEqual(parsed.error.issues, expected);
    }
  }
});

test("fluent and manual bootstrap agree across direct, Node and Lambda requests", async (t) => {
  const options = { maxBodyBytes: 32 };
  const manual = registerControllers(new Router(options), new Users());
  const app = Mostarda.create(options).addController(new Users());
  const { handle } = app;
  const lambda = toLambdaHandler(handle);
  const port = await availablePort();
  const server = await serve(app, port);
  t.after(() => server.close());

  const headers = { "content-type": "application/json" };
  for (const [path, body, status] of [
    ["/users", '{"name":"Ada"}', 201],
    ["/missing", "{}", 404],
    ["/users", "{}", 422],
    ["/users", "{", 400],
    ["/users", "x".repeat(33), 413],
    ["/users", '"throw"', 500],
  ] as const) {
    const request = {
      method: "POST",
      path,
      headers,
      query: { page: "3" },
      body: new TextEncoder().encode(body),
    };
    const direct = await handle(request);
    assert.equal(direct.statusCode, status);
    assert.deepEqual(direct, await manual.handle(request));
    const node = await fetch(`http://127.0.0.1:${port}${path}?page=3`, {
      method: request.method,
      headers,
      body,
    });
    const result = await lambda({
      rawPath: path,
      rawQueryString: "page=3",
      headers,
      body,
      requestContext: { http: { method: request.method } },
    });
    assert.equal(node.status, status);
    assert.equal(await node.text(), direct.body);
    assert.equal(result.statusCode, status);
    assert.equal(result.body, direct.body);
  }
});

test("extensions wrap equivalent wire responses directly, on Node and on Lambda", async (t) => {
  const users = new Users();
  const app = Mostarda.create({ maxBodyBytes: 32 }).addController(users);
  const { handle } = app;
  const lambda = toLambdaHandler(handle);
  const port = await availablePort();
  const server = await serve(app, port);
  t.after(() => server.close());

  app
    .use(async (_, next) => {
      const result = await next();
      return {
        ...result,
        headers: { ...result.headers, "x-observed": String(result.statusCode) },
      };
    })
    .use({
      setup({ route }) {
        route("POST", "/plugin", (request) => ({
          statusCode: 200,
          body: request.body,
        }));
      },
    })
    .use(async (request, next) => {
      if (request.path === "/fail") throw new Error(secret);
      if (request.query.page === "blocked")
        return { statusCode: 403, body: "blocked" };
      return next();
    });

  const headers = { "content-type": "application/json" };
  for (const [path, page, body, status] of [
    ["/users", "3", '{"name":"Ada"}', 201],
    ["/plugin", "3", '{"ok":true}', 200],
    ["/plugin", "3", "{", 400],
    ["/users", "blocked", "{", 403],
    ["/missing", "3", "{", 404],
    ["/users", "3", "x".repeat(33), 413],
    ["/users", "3", "{}", 422],
    ["/users", "3", '"throw"', 500],
    ["/fail", "3", "{}", 500],
  ] as const) {
    const before = users.calls;
    const direct = await handle({
      method: "POST",
      path,
      headers,
      query: { page },
      body: new TextEncoder().encode(body),
    });
    const response = await fetch(
      `http://127.0.0.1:${port}${path}?page=${page}`,
      { method: "POST", headers, body },
    );
    const result = await lambda({
      rawPath: path,
      rawQueryString: `page=${page}`,
      headers,
      body,
      requestContext: { http: { method: "POST" } },
    });
    assert.equal(direct.statusCode, status);
    assert.equal(direct.headers?.["x-observed"], String(status));
    assert.equal(response.status, status);
    assert.equal(response.headers.get("x-observed"), String(status));
    assert.equal(result.statusCode, status);
    assert.equal(result.headers?.["x-observed"], String(status));
    assert.equal(await response.text(), direct.body);
    assert.equal(result.body, direct.body);
    assert.doesNotMatch(JSON.stringify(direct), /private-sentinel/);
    assert.equal(users.calls - before, status === 201 ? 3 : 0);
    if (status === 201) assert.equal(direct.body, '{"name":"ADA","page":3}');
    if (status === 200) assert.equal(direct.body, body);
  }
});
