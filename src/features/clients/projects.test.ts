import assert from "node:assert/strict";
import { test } from "node:test";
import { fromCents, paidOn, toCents } from "./projects";

test("toCents reads money", () => {
  assert.equal(toCents("1,250.50", "Amount"), 125050);
  assert.equal(toCents("0.1", "Amount"), 10);
  assert.equal(toCents("", "Amount"), 0);
  assert.equal(toCents(null, "Amount"), 0);
});

test("toCents refuses bad money", () => {
  for (const bad of ["-5", "1.234", "abc", "1e3", "99999999999"]) assert.throws(() => toCents(bad, "Amount"), /Amount/);
});

test("fromCents round trips", () => {
  assert.equal(fromCents(125050), "1250.50");
  assert.equal(fromCents(0), "0.00");
});

test("paidOn matches the database rule", () => {
  assert.equal(paidOn("paid", null, "2026-12-06"), "2026-12-06");
  assert.equal(paidOn("paid", "2026-12-01", "2026-12-06"), "2026-12-01");
  assert.equal(paidOn("unpaid", "2026-12-01", "2026-12-06"), null);
  assert.equal(paidOn("invoiced", null, "2026-12-06"), null);
});
