#!/usr/bin/env node
/**
 * Minimal `.env` loader. No dependency. Does not override variables already
 * set in the process, and does not print values.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Parse a dotenv document. Supports `export KEY=value`, `#` comments, and
 * single- or double-quoted values. Does not expand `$VAR` references.
 * @param {string} text
 * @returns {Record<string, string>}
 */
export function parseDotEnv(text) {
  /** @type {Record<string, string>} */
  const env = {};
  for (const raw of String(text).split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("export ")) line = line.slice("export ".length).trim();
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eq + 1).trim();
    if (!(value.startsWith('"') || value.startsWith("'"))) {
      const hash = value.indexOf(" #");
      if (hash >= 0) value = value.slice(0, hash).trim();
      else if (value.startsWith("#")) value = "";
    }
    if (value.length >= 2) {
      const quote = value[0];
      if ((quote === '"' || quote === "'") && value.endsWith(quote)) {
        value = value.slice(1, -1);
      }
    }
    env[key] = value;
  }
  return env;
}

/**
 * Merge `parsed` into `processEnv` without overriding existing non-empty values.
 * @param {Record<string, string>} parsed
 * @param {NodeJS.ProcessEnv} processEnv
 */
export function applyDotEnv(parsed, processEnv) {
  for (const [key, value] of Object.entries(parsed)) {
    const current = processEnv[key];
    if (current != null && current.trim() !== "") continue;
    processEnv[key] = value;
  }
  return processEnv;
}

/**
 * Read `<root>/.env` when it exists. Missing file is a no-op.
 * @param {string} root
 * @param {NodeJS.ProcessEnv} [processEnv]
 */
export function loadDotEnv(root, processEnv = process.env) {
  let text;
  try {
    text = readFileSync(join(root, ".env"), "utf8");
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "ENOENT") return processEnv;
    throw err;
  }
  return applyDotEnv(parseDotEnv(text), processEnv);
}
