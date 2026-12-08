import assert from "node:assert/strict";
import { test } from "node:test";
import { demoContent } from "./demo-data";

const c = demoContent(new Date("2026-12-08T00:00:00Z"));

test("the demo client is labelled and its login is the demo login", () => {
  assert.equal(c.client.is_demo, true);
  assert.match(c.client.company, /demo/i);
  assert.equal(c.login.username, "demo");
});

test("milestones follow the database rules: paid has a date and only paid has one", () => {
  for (const m of c.milestones) {
    assert.equal(m.payment_status === "paid", m.paid_on !== null);
    assert.ok(Number.isInteger(m.amount_cents) && m.amount_cents >= 0);
  }
});

test("there is something to approve and something already approved, dates are relative to today", () => {
  assert.equal(c.approvals.filter((a) => !a.decided).length, 1);
  assert.equal(c.approvals.filter((a) => a.decided).length, 1);
  assert.equal(c.project.started_on, "2026-11-17");
  assert.equal(c.milestones[1].due_on, "2026-12-13");
});
