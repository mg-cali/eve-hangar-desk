import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pgliteDataDir } from "../pglite-data-dir.ts";

const PREFIX = "enc1:";

export function tokenKeyPath(env: NodeJS.ProcessEnv = process.env): string {
  return join(dirname(pgliteDataDir(process.cwd(), env)), "token.key");
}

export function loadDataKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const fromEnv = env.EVE_DATA_KEY?.trim();
  if (fromEnv) {
    const buf = Buffer.from(fromEnv, "base64");
    if (buf.length !== 32) throw new Error("EVE_DATA_KEY must be 32 bytes of base64.");
    return buf;
  }
  const path = tokenKeyPath(env);
  if (existsSync(path)) return readFileSync(path);
  mkdirSync(dirname(path), { recursive: true });
  const key = randomBytes(32);
  writeFileSync(path, key, { mode: 0o600 });
  try {
    chmodSync(path, 0o600);
  } catch {
    /* Windows may ignore the mode. */
  }
  return key;
}

export function sealSecret(plain: string, key: Buffer = loadDataKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, ciphertext]).toString("base64url");
}

/** Decrypts `enc1:` values. Older plaintext rows are returned unchanged. */
export function openSecret(stored: string | null | undefined, key: Buffer = loadDataKey()): string | null {
  if (!stored) return null;
  if (!stored.startsWith(PREFIX)) return stored;
  const raw = Buffer.from(stored.slice(PREFIX.length), "base64url");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
