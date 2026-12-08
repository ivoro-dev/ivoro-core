import assert from "node:assert/strict";
import { test } from "node:test";
import { describeEvent } from "./activity";

test("events read as plain sentences", () => {
  assert.equal(describeEvent("login", {}).text, "Logged in");
  assert.equal(describeEvent("approval_decided", { decision: "approved", title: "Logo" }).text, 'Approved "Logo"');
  assert.equal(describeEvent("approval_decided", { decision: "changes_requested", title: "Logo" }).text, 'Asked for changes on "Logo"');
  assert.equal(describeEvent("file_uploaded", { name: "a.pdf" }).text, "Uploaded a.pdf");
  assert.equal(describeEvent("file_uploaded", {}).text, "Uploaded a file");
  assert.equal(describeEvent("need_sent", { title: "Brand kit" }).text, 'Marked "Brand kit" as sent');
  assert.deepEqual(describeEvent("login_failed", { reason: "locked" }), { text: "Wrong passcode (login locked)", tone: "warn" });
});
