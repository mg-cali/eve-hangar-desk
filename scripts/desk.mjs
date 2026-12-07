#!/usr/bin/env node
/**
 * Local hangar desk on http://localhost:17421.
 * Sets VITE_AUTH_ENABLED=false in a Windows-safe way (npm scripts cannot).
 */
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadDotEnv } from "./load-dotenv.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
loadDotEnv(root);
process.env.VITE_AUTH_ENABLED = "false";
const wrapper = join(root, "scripts", "with-app-env.mjs");
const viteJs = join(root, "node_modules", "vite", "bin", "vite.js");

const child = spawn(
  process.execPath,
  [wrapper, process.execPath, viteJs, "dev", "--host", "127.0.0.1", "--port", "17421"],
  { stdio: "inherit", env: process.env, cwd: root },
);

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("error", (err) => {
  console.error("[desk] failed:", err?.message || err);
  process.exit(127);
});
child.on("exit", (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0));
});
