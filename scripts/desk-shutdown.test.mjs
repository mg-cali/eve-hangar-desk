import assert from "node:assert/strict";
import test from "node:test";
import { shutdownAllowed } from "./desk-shutdown.mjs";

test("shutdown allows loopback same-origin only", () => {
  assert.equal(shutdownAllowed({ ip: "127.0.0.1", secFetchSite: "same-origin" }), true);
  assert.equal(shutdownAllowed({ ip: "::1", secFetchSite: "same-origin" }), true);
  assert.equal(shutdownAllowed({ ip: "127.0.0.1", secFetchSite: "cross-site" }), false);
  assert.equal(shutdownAllowed({ ip: "127.0.0.1", secFetchSite: "" }), false);
  assert.equal(shutdownAllowed({ ip: "10.0.0.8", secFetchSite: "same-origin" }), false);
});
