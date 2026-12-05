import assert from "node:assert/strict";
import { test } from "node:test";
import { createSessionToken, hashPasscode, hashToken, verifyPasscode } from "./auth";

test("the right passcode verifies", async () => {
  const stored = await hashPasscode("correct horse battery");
  assert.equal(await verifyPasscode("correct horse battery", stored), true);
});

test("a wrong passcode does not verify", async () => {
  const stored = await hashPasscode("correct horse battery");
  assert.equal(await verifyPasscode("correct horse batterY", stored), false);
});

test("the stored value is salted and never holds the passcode", async () => {
  const a = await hashPasscode("correct horse battery");
  const b = await hashPasscode("correct horse battery");
  assert.notEqual(a, b);
  assert.match(a, /^scrypt\$[\w-]+\$[\w-]+$/);
  assert.ok(!a.includes("correct horse battery"));
});

test("a damaged stored value never verifies", async () => {
  for (const stored of ["", "x", "scrypt$", "scrypt$abc$", "scrypt$$", "md5$abc$def"]) {
    assert.equal(await verifyPasscode("", stored), false, stored);
    assert.equal(await verifyPasscode("anything at all", stored), false, stored);
  }
});

test("session tokens are random and 256 bits", () => {
  const a = createSessionToken();
  assert.notEqual(a, createSessionToken());
  assert.equal(Buffer.from(a, "base64url").length, 32);
});

test("token hash is SHA-256 in hex", () => {
  assert.equal(hashToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
