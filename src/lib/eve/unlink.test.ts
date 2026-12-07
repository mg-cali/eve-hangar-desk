import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planCharacterUnlink, REVOKE_FAILED_MESSAGE } from "./unlink-plan.ts";

describe("planCharacterUnlink", () => {
  it("deletes the local row after a successful revoke", () => {
    assert.deepEqual(planCharacterUnlink({ hadToken: true, revokeError: null }), { deleteLocal: true });
  });

  it("deletes a row that has no refresh token to revoke", () => {
    assert.deepEqual(planCharacterUnlink({ hadToken: false, revokeError: new Error("decrypt") }), {
      deleteLocal: true,
    });
  });

  it("keeps the row when CCP revoke fails", () => {
    assert.throws(
      () => planCharacterUnlink({ hadToken: true, revokeError: new Error("network") }),
      new Error(REVOKE_FAILED_MESSAGE),
    );
  });
});