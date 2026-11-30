#!/usr/bin/env node
/**
 * Upsert the rocks / Da Lat / Da Nang / Quảng Bình journal post only.
 *
 *   node scripts/seed-journal-rocks.mjs
 *
 * Or re-run the full set: npm run journal:seed-v3
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "seed-journal-v3.mjs")], {
  cwd: ROOT,
  stdio: "inherit",
  env: process.env,
});
process.exit(r.status ?? 1);
