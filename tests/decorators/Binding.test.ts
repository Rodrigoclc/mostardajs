import assert from "node:assert/strict";
import test from "node:test";
import { defineRequest } from "mostardajs";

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
