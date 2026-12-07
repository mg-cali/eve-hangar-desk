import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { projectRoot } from "./with-app-env.mjs";

/** Tracked text files only. Gitignored build output such as `.vercel/` is excluded. */
function files(root) {
  const listed = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" });
  return listed
    .split("\0")
    .filter(Boolean)
    .filter((rel) => !rel.endsWith("package-lock.json"))
    .filter((rel) => !/\.(png|jpe?g|gif|webp|ico)$/i.test(rel))
    .map((rel) => join(root, rel))
    .filter((path) => existsSync(path));
}

test("the working tree has no baked EVE client id or preview secret literal", () => {
  const root = projectRoot();
  const offenders = [];
  for (const path of files(root)) {
    if (path.endsWith("package-lock.json")) continue;
    const text = readFileSync(path, "utf8");
    if (/PREVIEW_CLIENT_SECRET\s*=\s*["'][0-9a-fA-F]{16,}["']/.test(text)) offenders.push(path);
    if (
      path.endsWith(`${join("src", "lib", "eve", "constants.ts")}`) &&
      /[0-9a-f]{32}/i.test(text)
    ) {
      offenders.push(path);
    }
  }
  assert.deepEqual(offenders, []);
});

test("source and docs do not contain a personal gmail address", () => {
  const root = projectRoot();
  const hits = [];
  for (const path of files(root)) {
    if (path.endsWith("package-lock.json")) continue;
    const text = readFileSync(path, "utf8");
    if (/[A-Za-z0-9._%+-]+@gmail\.com/.test(text)) hits.push(path);
  }
  assert.deepEqual(hits, []);
});
