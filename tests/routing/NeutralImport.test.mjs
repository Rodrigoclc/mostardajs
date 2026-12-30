import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

test("the application entry point works without Node HTTP", async () => {
  // This test file runs in its own process. Block even transitive HTTP imports.
  const loader = `
    export function resolve(specifier, context, nextResolve) {
      if (specifier === "node:http" || specifier === "http") {
        throw new Error("HTTP unavailable");
      }
      return nextResolve(specifier, context);
    }
  `;
  register("data:text/javascript," + encodeURIComponent(loader));
  await assert.rejects(import("node:http"), /HTTP unavailable/);
  const { Mostarda } = await import("mostardajs");
  const { handle } = Mostarda.create();
  const result = await handle({
    method: "GET",
    path: "/",
    headers: {},
    query: {},
  });
  assert.equal(result.statusCode, 404);
});
