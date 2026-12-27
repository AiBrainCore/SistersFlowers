const MAX_BYTES = 16 * 1024 * 1024;
const MAX_PIXELS = 64_000_000;
const MIME: Record<string, string[]> = {
  jpeg: ["image/jpeg", "image/jpg"],
  png: ["image/png"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  bmp: ["image/bmp", "image/x-ms-bmp"],
  tiff: ["image/tiff"],
};

import { merchantImageUrlIssue } from "./image-url";

export type ImageCheck = {
  url: string;
  ok: boolean;
  status?: number;
  finalUrl?: string;
  redirects: Array<{ status: number; location: string }>;
  mime?: string;
  format?: string;
  width?: number;
  height?: number;
  bytes?: number;
  errors: string[];
};

function trustedImageHost(value: string) {
  const url = new URL(value);
  return (
    !url.port &&
    (url.hostname === "sistersflowers.vn" ||
      url.hostname === "www.sistersflowers.vn" ||
      url.hostname === "vztzjqodazcolxfcljsf.supabase.co")
  );
}

async function readLimited(response: Response) {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new Error("image_too_large");
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

export async function checkMerchantImage(
  value: string,
  options: {
    fetch?: typeof fetch;
    retries?: number;
    retryDelayMs?: number;
  } = {},
): Promise<ImageCheck> {
  const request = options.fetch ?? fetch;
  const retries = options.retries ?? 2;
  let result: ImageCheck = { url: value, ok: false, redirects: [], errors: [] };

  for (let attempt = 0; attempt <= retries; attempt++) {
    result = { url: value, ok: false, redirects: [], errors: [] };
    let retry = false;
    try {
      let current = value;
      const signal = AbortSignal.timeout(30_000);
      for (let hop = 0; ; hop++) {
        const issue = merchantImageUrlIssue(current);
        if (issue) throw new Error(issue);
        if (!trustedImageHost(current))
          throw new Error("unexpected_image_host");
        const response = await request(current, {
          method: "GET",
          redirect: "manual",
          credentials: "omit",
          headers: {
            "User-Agent":
              "Mozilla/5.0 (compatible; Googlebot-Image/1.0; +http://www.google.com/bot.html)",
          },
          signal,
        });
        result.status = response.status;
        result.finalUrl = current;
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get("location");
          await response.body?.cancel();
          if (!location) throw new Error("redirect_without_location");
          current = new URL(location, current).toString();
          result.redirects.push({ status: response.status, location: current });
          if (hop >= 5) throw new Error("too_many_redirects");
          continue;
        }
        if (response.status !== 200) {
          await response.body?.cancel();
          retry = response.status === 429 || response.status >= 500;
          throw new Error(`http_${response.status}`);
        }
        result.mime = (response.headers.get("content-type") || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const data = await readLimited(response);
        result.bytes = data.length;
        const { default: sharp } = await import("sharp");
        try {
          const image = sharp(data, {
            failOn: "warning",
            limitInputPixels: MAX_PIXELS,
          });
          const meta = await image.metadata();
          result.format = meta.format;
          result.width = meta.width;
          result.height = meta.height;
          if (!meta.format || !MIME[meta.format]?.includes(result.mime)) {
            result.errors.push("mime_mismatch");
          }
          if (
            !meta.width ||
            !meta.height ||
            meta.width < 100 ||
            meta.height < 100
          ) {
            result.errors.push("image_too_small");
          }
          await image.raw().toBuffer();
        } catch {
          result.errors.push("invalid_image_data");
        }
        break;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.errors.push(message);
      if (
        error instanceof TypeError ||
        (error instanceof Error &&
          (error.name === "TimeoutError" || error.name === "AbortError"))
      ) {
        retry = true;
      }
    }
    if (!retry || attempt === retries) break;
    await new Promise((resolve) =>
      setTimeout(resolve, (options.retryDelayMs ?? 1000) * (attempt + 1)),
    );
  }
  result.ok = result.errors.length === 0;
  return result;
}
