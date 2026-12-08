import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import {
  createServiceSupabase,
  uploadCatalogObject,
} from "@/lib/catalog-storage";

const MAX_EDGE = 1600;
const TARGET_BYTES = 320_000;
/** Raw phone photos before compression — iPhone HEIC/JPEG can be large. */
export const STUDIO_PHOTO_MAX_RAW_BYTES = 18 * 1024 * 1024;

async function ensureServiceRoleEnv() {
  if (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY
  ) {
    return;
  }
  try {
    const raw = await readFile(
      path.join(process.cwd(), "secrets", "supabase-service.env"),
      "utf8",
    );
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    /* optional */
  }
}

export function looksLikeStudioPhoto(file: {
  type?: string;
  name?: string;
  size?: number;
}) {
  if (!file || !(file.size && file.size > 0)) return false;
  if (file.size > STUDIO_PHOTO_MAX_RAW_BYTES) return false;
  const mime = (file.type || "").toLowerCase();
  if (
    mime === "image/jpeg" ||
    mime === "image/jpg" ||
    mime === "image/png" ||
    mime === "image/webp" ||
    mime === "image/heic" ||
    mime === "image/heif" ||
    mime === "image/gif"
  ) {
    return true;
  }
  // iPhone / Safari often omit MIME; trust the extension.
  return /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || "");
}

async function encodeWebp(input: Buffer) {
  const meta = await sharp(input, { failOn: "none" }).rotate().metadata();
  const width = meta.width || MAX_EDGE;
  const height = meta.height || MAX_EDGE;
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));

  let quality = 84;
  let out = await sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width: targetW, withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toBuffer();

  while (out.byteLength > TARGET_BYTES && quality > 64) {
    quality -= 4;
    out = await sharp(input, { failOn: "none" })
      .rotate()
      .resize({ width: targetW, withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer();
  }
  return out;
}

/**
 * Normalize a studio line photo to WebP and store in catalog (or local public/).
 * Returns null when the bytes cannot be decoded (e.g. unsupported HEIC on server).
 */
export async function saveStudioOrderPhoto(opts: {
  bytes: Buffer;
  orderId: string;
  lineIndex: number;
  photoIndex: number;
  mime?: string;
  filenameHint?: string;
}): Promise<{ url: string; mime: string } | null> {
  if (!opts.bytes?.byteLength) return null;
  if (opts.bytes.byteLength > STUDIO_PHOTO_MAX_RAW_BYTES) return null;

  let webp: Buffer;
  try {
    webp = await encodeWebp(opts.bytes);
  } catch (error) {
    console.error("[studio-order-photo] sharp encode failed", {
      mime: opts.mime,
      name: opts.filenameHint,
      error,
    });
    return null;
  }

  const stamp = Date.now();
  const objectPath = `studio-orders/${opts.orderId}/l${opts.lineIndex}-${opts.photoIndex}-${stamp}.webp`;

  try {
    await ensureServiceRoleEnv();
    const supabase = createServiceSupabase();
    const url = await uploadCatalogObject(
      supabase,
      objectPath,
      webp,
      "image/webp",
    );
    return { url, mime: "image/webp" };
  } catch {
    const filename = `${opts.orderId}-${opts.lineIndex}-${opts.photoIndex}-${stamp}.webp`;
    const dir = path.join(process.cwd(), "public", "studio-orders");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), webp);
    return { url: `/studio-orders/${filename}`, mime: "image/webp" };
  }
}
