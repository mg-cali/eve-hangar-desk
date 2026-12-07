import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NodeFS } from "@electric-sql/pglite/nodefs";
import {
  ensurePgliteDataDir,
  hasPgliteDatabase,
  legacyPgliteDataDir,
  PGLITE_APP_FOLDER,
  PGLITE_DATA_DIR_REL,
  pgliteDataDir,
} from "./pglite-data-dir.ts";

describe("pgliteDataDir", () => {
  it("uses LocalAppData outside the git checkout", () => {
    assert.equal(
      pgliteDataDir("E:\\MGs Eve Tool", { LOCALAPPDATA: "C:\\Users\\dev\\AppData\\Local" }),
      join("C:\\Users\\dev\\AppData\\Local", PGLITE_APP_FOLDER, "pglite"),
    );
  });

  it("honors PGLITE_DATA_DIR when set", () => {
    assert.equal(
      pgliteDataDir("E:\\MGs Eve Tool", {
        LOCALAPPDATA: "C:\\Users\\dev\\AppData\\Local",
        PGLITE_DATA_DIR: "D:\\hangar-db",
      }),
      "D:\\hangar-db",
    );
  });

  it("keeps the old in-repo path as a copy source only", () => {
    assert.equal(legacyPgliteDataDir("E:\\MGs Eve Tool"), join("E:\\MGs Eve Tool", PGLITE_DATA_DIR_REL));
  });
});

describe("ensurePgliteDataDir", () => {
  const dirs: string[] = [];
  after(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it("copies the repo hangar into AppData once and does not delete the source", async () => {
    const root = await mkdtemp(join(tmpdir(), "eve-migrate-"));
    dirs.push(root);
    const cwd = join(root, "repo");
    const appData = join(root, "appdata");
    const legacy = join(cwd, "data", "pglite");
    mkdirSync(legacy, { recursive: true });
    writeFileSync(join(legacy, "PG_VERSION"), "17\n");
    writeFileSync(join(legacy, "marker.txt"), "keep-me");

    const dest = ensurePgliteDataDir(cwd, { LOCALAPPDATA: appData });
    assert.equal(dest, join(appData, PGLITE_APP_FOLDER, "pglite"));
    assert.equal(hasPgliteDatabase(dest), true);
    assert.equal(hasPgliteDatabase(legacy), true);
  });

  it("does not overwrite an existing AppData hangar", async () => {
    const root = await mkdtemp(join(tmpdir(), "eve-keep-"));
    dirs.push(root);
    const cwd = join(root, "repo");
    const appData = join(root, "appdata");
    const dest = join(appData, PGLITE_APP_FOLDER, "pglite");
    const legacy = join(cwd, "data", "pglite");
    mkdirSync(dest, { recursive: true });
    mkdirSync(legacy, { recursive: true });
    writeFileSync(join(dest, "PG_VERSION"), "dest\n");
    writeFileSync(join(legacy, "PG_VERSION"), "legacy\n");

    const used = ensurePgliteDataDir(cwd, { LOCALAPPDATA: appData });
    assert.equal(used, dest);
    assert.equal(hasPgliteDatabase(dest), true);
  });
});

describe("PGLite nodefs", () => {
  const dirs: string[] = [];
  after(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it("keeps hangar rows after close and reopen", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eve-pglite-"));
    dirs.push(dir);

    const first = new PGlite({ fs: new NodeFS(dir) });
    await first.waitReady;
    await first.exec(`
      create table eve_characters (
        user_id text not null,
        character_id bigint not null,
        character_name text not null
      )
    `);
    await first.query("insert into eve_characters values ($1, $2, $3)", ["dev-user", 1, "MG Gold"]);
    await first.close();

    const second = new PGlite({ fs: new NodeFS(dir) });
    await second.waitReady;
    const rows = await second.query<{ character_name: string }>(
      "select character_name from eve_characters where user_id = $1",
      ["dev-user"],
    );
    assert.equal(rows.rows[0]?.character_name, "MG Gold");
    await second.close();
  });
});
