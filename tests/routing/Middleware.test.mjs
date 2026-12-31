import assert from "node:assert/strict";
import test from "node:test";
import { Mostarda } from "mostardajs";

const request = { method: "GET", path: "/", headers: {}, query: {} };

test("captured handlers see middleware, early responses skip the rest and use closes immediately", async () => {
  const app = Mostarda.create();
  const { handle } = app;
  let skipped = 0;
  assert.equal(
    app.use(() => ({ statusCode: 401 })),
    app,
  );
  app.use(() => {
    skipped++;
    return { statusCode: 200 };
  });
  const first = handle(request);
  assert.throws(() => app.use(() => ({ statusCode: 204 })), /started/);
  assert.equal((await first).statusCode, 401);
  assert.equal(skipped, 0);
  assert.equal(app.handle, handle);
  assert.equal((await Mostarda.create().handle(request)).statusCode, 404);
});

test("each request gets one downstream call, even with concurrent next calls", async () => {
  let calls = 0;
  const app = Mostarda.create()
    .use(async (_, next) => {
      const [first, second] = await Promise.all([next(), next()]);
      return { statusCode: first.statusCode, body: String(second.statusCode) };
    })
    .use(async () => {
      calls++;
      await Promise.resolve();
      return { statusCode: 202 };
    });
  const results = await Promise.all([app.handle(request), app.handle(request)]);
  assert.deepEqual(results, Array(2).fill({ statusCode: 202, body: "500" }));
  assert.equal(calls, 2);
});

test("a retained next cannot resume a completed short circuit", async () => {
  let resume;
  let calls = 0;
  const app = Mostarda.create()
    .use((_, next) => {
      resume = next;
      return { statusCode: 403 };
    })
    .use(() => {
      calls++;
      return { statusCode: 200 };
    });
  assert.equal((await app.handle(request)).statusCode, 403);
  assert.equal((await resume()).statusCode, 500);
  assert.equal(calls, 0);
});

test("middleware failures become safe responses that upstream can replace", async () => {
  for (const fail of [
    () => {
      throw new Error("private-sentinel");
    },
    async () => {
      throw new Error("private-sentinel");
    },
    async (_, next) => {
      await next();
      throw new Error("private-sentinel");
    },
  ]) {
    let observed;
    const app = Mostarda.create()
      .use(async (_, next) => {
        observed = await next();
        return { statusCode: 503 };
      })
      .use(fail);
    assert.equal((await app.handle(request)).statusCode, 503);
    assert.equal(observed.statusCode, 500);
    assert.equal(JSON.parse(observed.body).error.code, "INTERNAL_SERVER_ERROR");
    assert.doesNotMatch(JSON.stringify(observed), /private-sentinel/);
    assert.deepEqual(
      await Mostarda.create().use(fail).handle(request),
      observed,
    );
  }
});

test("a queued next cannot undo a synchronous short circuit", async () => {
  let calls = 0;
  const app = Mostarda.create()
    .use((_, next) => {
      queueMicrotask(next);
      return { statusCode: 403 };
    })
    .use(() => {
      calls++;
      return { statusCode: 204 };
    });
  assert.equal((await app.handle(request)).statusCode, 403);
  assert.equal(calls, 0);
});

test("repeated middleware registrations each get a fresh next after async work", async () => {
  let calls = 0;
  const wait = async (_, next) => {
    await Promise.resolve();
    calls++;
    return next();
  };
  const app = Mostarda.create().use(wait).use(wait);
  assert.equal((await app.handle(request)).statusCode, 404);
  assert.equal(calls, 2);
});

test("invalid JS middleware results fail safely for sync and async callbacks", async () => {
  for (const invalid of [
    undefined,
    {},
    { statusCode: 200, body: { raw: "private-sentinel" } },
  ]) {
    for (const callback of [() => invalid, async () => invalid]) {
      const result = await Mostarda.create().use(callback).handle(request);
      assert.equal(result?.statusCode, 500);
      assert.doesNotMatch(JSON.stringify(result), /private-sentinel/);
    }
  }
});
