import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveEveCredentials } from "./credentials.server.ts";

describe("resolveEveCredentials", () => {
  it("uses the environment when no row is saved", () => {
    assert.deepEqual(
      resolveEveCredentials(undefined, {
        EVE_CLIENT_ID: " public-client ",
        EVE_CLIENT_SECRET: " secret ",
      }),
      { client_id: "public-client", client_secret: "secret" },
    );
  });

  it("keeps a saved row ahead of the environment", () => {
    assert.deepEqual(
      resolveEveCredentials(
        { client_id: "saved-id", client_secret: "saved-secret" },
        { EVE_CLIENT_ID: "env-id", EVE_CLIENT_SECRET: "env-secret" },
      ),
      { client_id: "saved-id", client_secret: "saved-secret" },
    );
  });

  it("fills blank saved fields from the environment", () => {
    assert.deepEqual(
      resolveEveCredentials(
        { client_id: "  ", client_secret: "" },
        { EVE_CLIENT_ID: "env-id", EVE_CLIENT_SECRET: "env-secret" },
      ),
      { client_id: "env-id", client_secret: "env-secret" },
    );
  });

  it("returns empty placeholders when nothing is configured", () => {
    assert.deepEqual(resolveEveCredentials(undefined, {}), {
      client_id: "",
      client_secret: null,
    });
  });
});
