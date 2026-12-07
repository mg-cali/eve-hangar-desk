import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NodeFS } from "@electric-sql/pglite/nodefs";
import { isPgliteStartupAbort, resetPgliteWal } from "./pglite-reset-wal.ts";

describe("resetPgliteWal", () => {
  const dirs: string[] = [];
  after(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it("recovers rows after a torn WAL checkpoint", async () => {
    const dir = await mkdtemp(join(tmpdir(), "eve-wal-"));
    dirs.push(dir);

    const first = new PGlite({ fs: new NodeFS(dir) });
    await first.waitReady;
    await first.exec("create table eve_characters (character_name text not null)");
    await first.query("insert into eve_characters values ($1)", ["MG Gold"]);
    await first.close();

    const walDir = join(dir, "pg_wal");
    const segments = (await readdir(walDir)).filter((name) => /^[0-9A-F]{24}$/.test(name));
    assert.ok(segments.length > 0);
    writeFileSync(join(walDir, segments[0]!), Buffer.alloc(16 * 1024 * 1024));

    await assert.rejects(
      async () => {
        const broken = new PGlite({ fs: new NodeFS(dir) });
        await broken.waitReady;
      },
      (err: unknown) => isPgliteStartupAbort(err),
    );

    await resetPgliteWal(dir);

    const recovered = new PGlite({ fs: new NodeFS(dir) });
    await recovered.waitReady;
    const rows = await recovered.query<{ character_name: string }>(
      "select character_name from eve_characters",
    );
    assert.equal(rows.rows[0]?.character_name, "MG Gold");
    await recovered.close();
  });
});
