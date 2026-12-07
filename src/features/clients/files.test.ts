import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBytes, safeName, storagePath } from "./files";

test("safeName keeps ordinary names and strips paths and odd characters", () => {
  assert.equal(safeName("logo.png"), "logo.png");
  assert.equal(safeName("C:\\Users\\me\\My Brand Kit (v2).pdf"), "My-Brand-Kit-v2.pdf");
  assert.equal(safeName("../../etc/passwd"), "passwd");
  assert.equal(safeName("café menu.pdf"), "cafe-menu.pdf");
  assert.equal(safeName("日本語"), "file");
  assert.equal(safeName(""), "file");
});

test("storagePath follows the agreed layout", () => {
  assert.equal(storagePath("c1", "p1", "f1", "a b.png"), "client/c1/project/p1/f1-a-b.png");
});

test("formatBytes", () => {
  assert.equal(formatBytes(500), "500 B");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(26214400), "25.0 MB");
});
