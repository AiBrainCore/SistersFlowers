/**
 * Upsert Web Push VAPID keys into a .env file.
 *
 *   ENV_FILE=/var/www/sisters-flowers/.env \
 *   VAPID_ENV_FILE=/tmp/sf-vapid.env \
 *   node scripts/apply-vapid-env.mjs
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const envPath = process.env.ENV_FILE || "/var/www/sisters-flowers/.env";
const vapidEnvPath = process.env.VAPID_ENV_FILE || "";

const KEYS = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"];

function parseEnvFile(text) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith("'") && value.endsWith("'")) ||
      (value.startsWith('"') && value.endsWith('"'))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function upsert(text, key, value) {
  const needsQuote = /[\s#"'$\\!]/.test(value);
  const line = needsQuote
    ? `${key}='${value.replace(/'/g, `'\\''`)}'`
    : `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(text)) return text.replace(re, line);
  const base = text.endsWith("\n") || text.length === 0 ? text : `${text}\n`;
  return `${base}${line}\n`;
}

/** @type {Record<string, string>} */
const fromFile =
  vapidEnvPath && existsSync(vapidEnvPath)
    ? parseEnvFile(readFileSync(vapidEnvPath, "utf8"))
    : {};

/** @type {Record<string, string>} */
const updates = {};
for (const key of KEYS) {
  const v = fromFile[key] ?? process.env[key];
  if (v != null && String(v).trim() !== "") updates[key] = String(v).trim();
}

if (!updates.VAPID_SUBJECT) {
  updates.VAPID_SUBJECT = "mailto:info@sistersflowers.vn";
}

if (!updates.VAPID_PUBLIC_KEY || !updates.VAPID_PRIVATE_KEY) {
  console.error(
    "Missing VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (set VAPID_ENV_FILE or env).",
  );
  process.exit(1);
}

let text = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
for (const [key, value] of Object.entries(updates)) {
  text = upsert(text, key, value);
}
writeFileSync(envPath, text.endsWith("\n") ? text : `${text}\n`, "utf8");
console.log(
  `Updated ${envPath}: ${Object.keys(updates).sort().join(", ")}`,
);
