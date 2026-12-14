import assert from "node:assert/strict";
import { test } from "node:test";
import { welcomeMessage } from "./welcome";

test("welcome message has the link and username, greets by first name, and no passcode", () => {
  const m = welcomeMessage({ displayName: "Sam Lee", username: "sam.lee", portalUrl: "https://portal.ivoro.dev" });
  assert.ok(m.startsWith("Hi Sam,"));
  assert.ok(m.includes("Link: https://portal.ivoro.dev\n"));
  assert.ok(m.includes("Username: sam.lee\n"));
  assert.ok(m.includes("separate message"));
  assert.ok(!/passcode:/i.test(m));
});

test("a blank display name still greets", () => {
  assert.ok(welcomeMessage({ displayName: "  ", username: "a", portalUrl: "x" }).startsWith("Hi there,"));
});

test("greets past a title", () => {
  const text = welcomeMessage({ displayName: "Dr. Naomi Hall", username: "naomi", portalUrl: "https://portal.ivoro.dev" });
  assert.ok(text.startsWith("Hi Naomi,"));
});
