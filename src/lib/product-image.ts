import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import {
  createServiceSupabase,
  ensureServiceRoleEnv,
  getSupabaseUrl,
  uploadCatalogObject,
} from "@/lib/catalog-storage";

export const PRODUCT_IMAGE_MAX_EDGE = 4096;
const MAX_EDGE = PRODUCT_IMAGE_MAX_EDGE;
const WEBP_QUALITY = 90;
const JPEG_QUALITY = 88;
export const PRODUCT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
/** Google Merchant rejects a product image larger than 16 MB. */
export const PRODUCT_IMAGE_STORED_MAX_BYTES = 16 * 1024 * 1024;

export class ProductImageError extends Error {
  constructor(
    readonly code: "invalid_image" | "storage_failed",
    message: string,
  ) {
    super(message);
  }
}

export type StoredProductImage = {
  image: string;
  imageFallback: string;
  width: number;
  height: number;
};

export const RECOMMENDED_SHORT_SIDE = 1600;

export function shortSideBelowRecommendation(width: number, height: number) {
  return Math.min(width, height) < RECOMMENDED_SHORT_SIDE;
}

/** Encode the same WebP + JPEG pair the catalog importer stores. */
export async function encodeProductImage(bytes: Buffer) {
  if (!bytes.byteLength || bytes.byteLength > PRODUCT_IMAGE_MAX_BYTES) {
    throw new ProductImageError("invalid_image", "Image is empty or larger than 10 MB");
  }
  try {
    const meta = await sharp(bytes, { failOn: "error" }).metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format || "")) {
      throw new Error(`Unsupported format ${meta.format}`);
    }
    const base = await sharp(bytes, { failOn: "error" })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .toBuffer();
    let webpQ = WEBP_QUALITY;
    let jpegQ = JPEG_QUALITY;
    let webp = await sharp(base).webp({ quality: webpQ, effort: 4 }).toBuffer();
    let jpeg = await sharp(base).jpeg({ quality: jpegQ, mozjpeg: true }).toBuffer();
    while (
      (webp.byteLength > PRODUCT_IMAGE_STORED_MAX_BYTES ||
        jpeg.byteLength > PRODUCT_IMAGE_STORED_MAX_BYTES) &&
      webpQ > 72 &&
      jpegQ > 72
    ) {
      webpQ -= 4;
      jpegQ -= 4;
      webp = await sharp(base).webp({ quality: webpQ, effort: 4 }).toBuffer();
      jpeg = await sharp(base).jpeg({ quality: jpegQ, mozjpeg: true }).toBuffer();
    }
    if (
      webp.byteLength > PRODUCT_IMAGE_STORED_MAX_BYTES ||
      jpeg.byteLength > PRODUCT_IMAGE_STORED_MAX_BYTES
    ) {
      throw new Error("Encoded product image is larger than 16 MB");
    }
    const stored = await sharp(webp).metadata();
    return {
      webp,
      jpeg,
      width: stored.width || 0,
      height: stored.height || 0,
    };
  } catch (error) {
    throw new ProductImageError(
      "invalid_image",
      error instanceof Error ? error.message : "Unreadable image",
    );
  }
}

type Uploader = (objectPath: string, body: Buffer, contentType: string) => Promise<string>;

async function storageUploader(): Promise<Uploader | null> {
  await ensureServiceRoleEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!getSupabaseUrl() || !key) {
    if (process.env.NODE_ENV === "production") return null;
    // Local development without storage credentials.
    return async (objectPath, body) => {
      const name = objectPath.replace(/\//g, "-");
      const dir = path.join(process.cwd(), "public", "bouquets", "uploads");
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), body);
      return `/bouquets/uploads/${name}`;
    };
  }
  const supabase = createServiceSupabase();
  return (objectPath, body, contentType) =>
    uploadCatalogObject(supabase, objectPath, body, contentType);
}

/** Store a new photo pair in the catalog bucket under a unique name. */
export async function storeProductImage(
  opts: { bytes: Buffer; slug: string; productType: string },
  uploader?: Uploader,
): Promise<StoredProductImage> {
  const { webp, jpeg, width, height } = await encodeProductImage(opts.bytes);
  const slug = opts.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/(^-|-$)/g, "") || "product";
  const type = opts.productType.replace(/[^a-z0-9-]+/g, "") || "bouquet";
  const stem = `${type}/${slug}/main-${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  try {
    const upload = uploader || (await storageUploader());
    if (!upload) throw new Error("Catalog storage is not configured");
    const image = await upload(`${stem}.webp`, webp, "image/webp");
    const imageFallback = await upload(`${stem}.jpg`, jpeg, "image/jpeg");
    return { image, imageFallback, width, height };
  } catch (error) {
    throw new ProductImageError(
      "storage_failed",
      error instanceof Error ? error.message : "Catalog storage upload failed",
    );
  }
}

function imageStem(url: string) {
  return url.split(/[?#]/)[0].replace(/\.(webp|jpe?g|png)$/i, "");
}

/** Use the JPEG fallback only when it belongs to the current main photo. */
export function analysisImageSource(image: string, imageFallback?: string | null) {
  if (imageFallback && imageStem(imageFallback) === imageStem(image)) return imageFallback;
  return image;
}
