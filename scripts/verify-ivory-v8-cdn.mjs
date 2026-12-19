import { createHash } from "crypto";
import { writeFileSync, unlinkSync } from "fs";
import { execFileSync } from "child_process";
import { downloadFalCdnForImport } from "../src/features/animation-studio/url-import.ts";
import { IVORY_V8_PACKAGE } from "../src/features/animation-studio/ivory-v8-package.ts";

const master = await downloadFalCdnForImport(IVORY_V8_PACKAGE.master.url);
const sha = createHash("sha256").update(master.bytes).digest("hex");
const path = "/tmp/ivory-v8-master.mp4";
writeFileSync(path, master.bytes);
const duration = execFileSync(
  "ffprobe",
  ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
  { encoding: "utf8" },
).trim();
unlinkSync(path);
console.log(JSON.stringify({
  byteSize: master.bytes.byteLength,
  mimeType: master.mimeType,
  sha256: sha,
  durationSec: Number(duration),
  durationMs: Math.round(Number(duration) * 1000),
}, null, 2));
