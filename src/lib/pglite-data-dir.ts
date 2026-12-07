import { cpSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Old in-repo path. Kept as a one-time copy source; git never tracks it. */
export const PGLITE_DATA_DIR_REL = "data/pglite";

export const PGLITE_APP_FOLDER = "MGs Eve Tool";

export function pgliteDataDir(
  _cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env.PGLITE_DATA_DIR?.trim();
  if (override) return override;
  const localAppData = env.LOCALAPPDATA?.trim();
  if (localAppData) return join(localAppData, PGLITE_APP_FOLDER, "pglite");
  return join(homedir(), ".mgs-eve-online-tool", "pglite");
}

export function legacyPgliteDataDir(cwd: string = process.cwd()): string {
  return join(cwd, PGLITE_DATA_DIR_REL);
}

export function hasPgliteDatabase(dir: string): boolean {
  return existsSync(join(dir, "PG_VERSION"));
}

/**
 * Hangar files live outside the git checkout so `git pull` / `git clean`
 * cannot delete linked characters. Copies `data/pglite` once if AppData is empty.
 * Never deletes the source.
 */
export function ensurePgliteDataDir(
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): string {
  const dest = pgliteDataDir(cwd, env);
  if (hasPgliteDatabase(dest)) return dest;

  const legacy = legacyPgliteDataDir(cwd);
  if (hasPgliteDatabase(legacy) && legacy !== dest) {
    mkdirSync(dest, { recursive: true });
    try {
      cpSync(legacy, dest, { recursive: true });
    } catch {
      return legacy;
    }
    if (!hasPgliteDatabase(dest)) return legacy;
  }

  return dest;
}
