import assert from "node:assert/strict";
import test from "node:test";
import { Mostarda } from "mostardajs";

const get = (path) => ({ method: "GET", path, headers: {}, query: {} });
const ok = () => ({ statusCode: 200 });

test("one setup per app, independent state and concurrent first requests", async () => {
  let setups = 0;
  const plugin = {
    setup({ route }) {
      setups++;
      let count = 0;
      route("GET", "/count", () => ({
        statusCode: 200,
        body: { count: ++count },
      }));
    },
  };
  const a = Mostarda.create();
  const { handle } = a;
  const b = Mostarda.create();
  assert.equal(a.use(plugin).use(plugin), a);
  assert.equal(setups, 1);
  b.use(plugin);
  const first = handle(get("/count"));
  assert.throws(() => a.use(plugin), /started/);
  assert.throws(() => a.use({ setup() {} }), /started/);
  const results = await Promise.all([
    first,
    handle(get("/count")),
    b.handle(get("/count")),
  ]);
  assert.deepEqual(
    results.map((r) => r.body),
    ['{"count":1}', '{"count":2}', '{"count":1}'],
  );
  assert.equal(setups, 2);
});

test("a thrown setup discards staged routes, expires capabilities and allows retry", async () => {
  const app = Mostarda.create();
  let saved;
  const failure = new Error("private-sentinel");
  let fail = true;
  const plugin = {
    setup({ route }) {
      saved = route;
      route("GET", "/ready", ok);
      if (fail) throw failure;
    },
  };
  assert.throws(
    () => app.use(plugin),
    (error) => error === failure,
  );
  assert.throws(() => saved("GET", "/late", ok), /closed/);
  fail = false;
  app.use(plugin);
  assert.throws(() => saved("GET", "/late", ok), /closed/);
  assert.equal((await app.handle(get("/ready"))).statusCode, 200);
  assert.equal((await app.handle(get("/late"))).statusCode, 404);
});

test("late collisions and reentrant setup cannot leak routes or middleware", async () => {
  const app = Mostarda.create().use({
    setup({ route }) {
      route("GET", "/users/{id}", ok);
    },
  });
  for (const [attempt, reason] of [
    [(route) => route("GET", "/users/{other}", ok), /Duplicate route/],
    [() => app.use(() => ({ statusCode: 401 })), /during plugin setup/],
    [() => app.addControllers([]), /during plugin setup/],
    [() => app.handle(get("/pending")), /during plugin setup/],
  ]) {
    assert.throws(
      () =>
        app.use({
          setup({ route }) {
            route("GET", "/pending", ok);
            attempt(route);
          },
        }),
      reason,
    );
  }
  assert.equal((await app.handle(get("/pending"))).statusCode, 404);
  assert.equal((await app.handle(get("/users/1"))).statusCode, 200);
});

test("invalid and async plugins fail at setup without unhandled rejections", async () => {
  const app = Mostarda.create();
  for (const invalid of [
    null,
    {},
    { setup: 1 },
    Object.assign(() => {}, { setup() {} }),
  ]) {
    assert.throws(() => app.use(invalid), TypeError);
  }
  for (const setup of [
    async ({ route }) => {
      route("GET", "/partial", ok);
      throw new Error("private-sentinel");
    },
    async ({ route }) => {
      await Promise.resolve();
      route("GET", "/late", ok);
    },
    () => true,
  ])
    assert.throws(() => app.use({ setup }), /synchronous/);
  assert.equal((await app.handle(get("/partial"))).statusCode, 404);
  assert.equal((await app.handle(get("/late"))).statusCode, 404);
});
