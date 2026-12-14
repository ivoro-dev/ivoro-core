import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAddedBy } from "./added-by";

test("keeps a known person", () => {
  assert.equal(parseAddedBy("uswa"), "uswa");
  assert.equal(parseAddedBy("danish"), "danish");
});

test("falls back to Danish when nothing or something else is saved", () => {
  for (const value of [null, undefined, "", "Uswa ", "someone"]) assert.equal(parseAddedBy(value), "danish");
});
