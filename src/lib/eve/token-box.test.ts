import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { openSecret, sealSecret } from "./token-box.ts";

describe("token box", () => {
  it("round-trips a refresh token and leaves plaintext readable", () => {
    const key = randomBytes(32);
    const sealed = sealSecret("refresh-token-value", key);
    assert.equal(sealed.startsWith("enc1:"), true);
    assert.equal(openSecret(sealed, key), "refresh-token-value");
    assert.equal(openSecret("legacy-plain", key), "legacy-plain");
    assert.equal(openSecret(null, key), null);
  });
});
