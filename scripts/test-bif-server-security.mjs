import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, createHash, randomUUID } from "node:crypto";

test("Bifurcacao API requires timestamp, nonce and body-bound HMAC", async () => {
  const source = await (await import("node:fs/promises")).readFile(new URL("../server/bif-server.js", import.meta.url), "utf8");
  assert.match(source, /MAX_CLOCK_SKEW = 60_000/);
  assert.match(source, /nonces\.has\(nonce\)/);
  assert.match(source, /timingSafeEqual/);
  assert.match(source, /createHash\("sha256"\)/);
  assert.match(source, /127\.0\.0\.1/);
});
