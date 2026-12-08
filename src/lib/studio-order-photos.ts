import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import {
  createServiceSupabase,
  uploadCatalogObject,
} from "@/lib/catalog-storage";

const MAX_EDGE = 1280;
const TARGET_BYTES = 280_000;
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

function sniffImageMime(bytes: Buffer): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 4, 8) === "ftyp"
  ) {
    const brand = bytes.toString("ascii", 8, 12);
    if (/heic|heif|mif1|msf1/i.test(brand)) return "image/heic";
  }
  if (bytes.length >= 6 && bytes.toString("ascii", 0, 6) === "GIF87a") {
    return "image/gif";
  }
  if (bytes.length >= 6 && bytes.toString("ascii", 0, 6) === "GIF89a") {
    return "image/gif";
  }
  return null;
}

export function looksLikeStudioPhoto(file: {
  type?: string;
  name?: string;
  size?: number;
}) {
  if (!file || !(file.size && file.size > 0)) return false;
  if (file.size > STUDIO_PHOTO_MAX_RAW_BYTES) return false;
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("image/")) return true;
  // iPhone / Safari often omit MIME; trust the extension when present.
  if (/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || "")) return true;
  // Camera capture can be nameless — accept modest blobs and sniff later.
  return file.size >= 64;
}

async function encodeWebp(input: Buffer) {
  const meta = await sharp(input, { failOn: "none" }).rotate().metadata();
  const width = meta.width || MAX_EDGE;
  const height = meta.height || MAX_EDGE;
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));

  let quality = 80;
  let out = await sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width: targetW, withoutEnlargement: true })
    .webp({ quality, effort: 2 })
    .toBuffer();

  while (out.byteLength > TARGET_BYTES && quality > 62) {
    quality -= 6;
    out = await sharp(input, { failOn: "none" })
      .rotate()
      .resize({ width: targetW, withoutEnlargement: true })
      .webp({ quality, effort: 1 })
      .toBuffer();
  }
  return out;
}

async function encodeJpegFallback(input: Buffer) {
  return sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width: MAX_EDGE, withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

async function storeProcessed(opts: {
  orderId: string;
  lineIndex: number;
  photoIndex: number;
  bytes: Buffer;
  mime: string;
  ext: string;
}) {
  const stamp = Date.now();
  const objectPath = `studio-orders/${opts.orderId}/l${opts.lineIndex}-${opts.photoIndex}-${stamp}.${opts.ext}`;
  try {
    await ensureServiceRoleEnv();
    const supabase = createServiceSupabase();
    const url = await uploadCatalogObject(
      supabase,
      objectPath,
      opts.bytes,
      opts.mime,
    );
    return { url, mime: opts.mime };
  } catch {
    const filename = `${opts.orderId}-${opts.lineIndex}-${opts.photoIndex}-${stamp}.${opts.ext}`;
    const dir = path.join(process.cwd(), "public", "studio-orders");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), opts.bytes);
    return { url: `/studio-orders/${filename}`, mime: opts.mime };
  }
}

/**
 * Normalize a studio line photo and store in catalog (or local public/).
 * Returns null only when bytes are empty / too large / undecodable.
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

  const sniffed = sniffImageMime(opts.bytes);
  const declared = (opts.mime || "").toLowerCase();

  // Client often already compressed JPEG — skip slow re-encode when small enough.
  if (
    (sniffed === "image/jpeg" || declared === "image/jpeg") &&
    opts.bytes.byteLength <= TARGET_BYTES
  ) {
    try {
      return await storeProcessed({
        orderId: opts.orderId,
        lineIndex: opts.lineIndex,
        photoIndex: opts.photoIndex,
        bytes: opts.bytes,
        mime: "image/jpeg",
        ext: "jpg",
      });
    } catch (error) {
      console.error("[studio-order-photo] fast jpeg store failed", error);
    }
  }

  try {
    const webp = await encodeWebp(opts.bytes);
    return storeProcessed({
      orderId: opts.orderId,
      lineIndex: opts.lineIndex,
      photoIndex: opts.photoIndex,
      bytes: webp,
      mime: "image/webp",
      ext: "webp",
    });
  } catch (error) {
    console.error("[studio-order-photo] webp encode failed, trying jpeg", {
      mime: declared || sniffed,
      name: opts.filenameHint,
      error,
    });
  }

  try {
    const jpeg = await encodeJpegFallback(opts.bytes);
    return storeProcessed({
      orderId: opts.orderId,
      lineIndex: opts.lineIndex,
      photoIndex: opts.photoIndex,
      bytes: jpeg,
      mime: "image/jpeg",
      ext: "jpg",
    });
  } catch (error) {
    console.error("[studio-order-photo] jpeg encode failed", {
      mime: declared || sniffed,
      name: opts.filenameHint,
      error,
    });
  }

  // Last resort: store original JPEG/PNG/WebP bytes unchanged.
  if (sniffed === "image/jpeg" || sniffed === "image/png" || sniffed === "image/webp") {
    const ext =
      sniffed === "image/png" ? "png" : sniffed === "image/webp" ? "webp" : "jpg";
    try {
      return await storeProcessed({
        orderId: opts.orderId,
        lineIndex: opts.lineIndex,
        photoIndex: opts.photoIndex,
        bytes: opts.bytes,
        mime: sniffed,
        ext,
      });
    } catch (error) {
      console.error("[studio-order-photo] raw store failed", error);
    }
  }

  return null;
}
