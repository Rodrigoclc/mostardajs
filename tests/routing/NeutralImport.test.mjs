import assert from "node:assert/strict";
import * as hooks from "node:module";
import test from "node:test";

test("the application entry point works without Node HTTP", async () => {
  // This test file runs in its own process. Block even transitive HTTP imports.
  function resolve(specifier, context, nextResolve) {
    if (specifier === "node:http" || specifier === "http") {
      throw new Error("HTTP unavailable");
    }
    return nextResolve(specifier, context);
  }
  if (hooks.registerHooks) {
    hooks.registerHooks({ resolve });
  } else {
    // Node 22 before 22.15 only supports asynchronous module hooks.
    hooks.register(
      "data:text/javascript," + encodeURIComponent(`export ${resolve}`),
    );
  }
  await assert.rejects(import("node:http"), /HTTP unavailable/);
  const { Mostarda } = await import("mostardajs");
  const { handle } = Mostarda.create()
    .use((_, next) => next())
    .use({
      setup({ route }) {
        route("GET", "/plugin", () => ({ statusCode: 204 }));
      },
    });
  const result = await handle({
    method: "GET",
    path: "/",
    headers: {},
    query: {},
  });
  assert.equal(result.statusCode, 404);
  assert.equal(
    (await handle({ method: "GET", path: "/plugin", headers: {}, query: {} }))
      .statusCode,
    204,
  );
});
