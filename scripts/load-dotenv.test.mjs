import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { applyDotEnv, loadDotEnv, parseDotEnv } from "./load-dotenv.mjs";

test("parses comments, export, and quotes", () => {
  assert.deepEqual(
    parseDotEnv(`
# comment
export EVE_CLIENT_ID=abc
EVE_CLIENT_SECRET="keep # this"
EMPTY=
QUOTED='x'
`),
    {
      EVE_CLIENT_ID: "abc",
      EVE_CLIENT_SECRET: "keep # this",
      EMPTY: "",
      QUOTED: "x",
    },
  );
});

test("does not override an existing process value", () => {
  const env = { EVE_CLIENT_ID: "already" };
  applyDotEnv({ EVE_CLIENT_ID: "from-file", EVE_CLIENT_SECRET: "s" }, env);
  assert.equal(env.EVE_CLIENT_ID, "already");
  assert.equal(env.EVE_CLIENT_SECRET, "s");
});

test("loads a .env file and ignores a missing one", () => {
  const root = mkdtempSync(join(tmpdir(), "dotenv-"));
  const env = {};
  loadDotEnv(root, env);
  assert.deepEqual(env, {});
  writeFileSync(join(root, ".env"), "EVE_CLIENT_ID=from-file\n");
  loadDotEnv(root, env);
  assert.equal(env.EVE_CLIENT_ID, "from-file");
});
