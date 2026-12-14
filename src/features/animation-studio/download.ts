import { lookup } from "dns/promises";
import { isIP } from "net";
import { AnimationStudioError } from "./errors";

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "audio/wav",
  "audio/mpeg",
  "audio/mp4",
  "video/mp4",
  "application/octet-stream",
]);

export type HostResolver = (hostname: string) => Promise<string[]>;

async function defaultResolve(hostname: string): Promise<string[]> {
  const results = await lookup(hostname, { all: true });
  return results.map((row) => row.address);
}

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inCidr(ip: string, base: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

export function isBlockedAddress(address: string): boolean {
  const mapped = address.toLowerCase().startsWith("::ffff:")
    ? address.slice(address.toLowerCase().lastIndexOf(":") + 1)
    : address;
  if (isIP(mapped) === 4) {
    return (
      inCidr(mapped, "0.0.0.0", 8) ||
      inCidr(mapped, "10.0.0.0", 8) ||
      inCidr(mapped, "127.0.0.0", 8) ||
      inCidr(mapped, "169.254.0.0", 16) ||
      inCidr(mapped, "172.16.0.0", 12) ||
      inCidr(mapped, "192.168.0.0", 16) ||
      inCidr(mapped, "100.64.0.0", 10) ||
      inCidr(mapped, "192.0.0.0", 24) ||
      inCidr(mapped, "198.18.0.0", 15) ||
      inCidr(mapped, "224.0.0.0", 4) ||
      mapped === "255.255.255.255"
    );
  }
  const lower = address.toLowerCase();
  return (
    lower === "::1" ||
    lower === "::" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80") ||
    lower.startsWith("ff")
  );
}

export async function assertSafeDownloadUrl(
  raw: string,
  resolveHost: HostResolver = defaultResolve,
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AnimationStudioError("unsafe_url");
  }
  if (url.protocol !== "https:") throw new AnimationStudioError("unsafe_url");
  if (url.username || url.password) throw new AnimationStudioError("unsafe_url");
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal" ||
    host === "metadata"
  ) {
    throw new AnimationStudioError("unsafe_url");
  }
  const addresses = isIP(host) ? [host] : await resolveHost(host);
  if (!addresses.length) throw new AnimationStudioError("unsafe_url");
  for (const address of addresses) {
    if (isBlockedAddress(address)) throw new AnimationStudioError("unsafe_url");
  }
  return url;
}

export async function downloadProviderAsset(
  rawUrl: string,
  resolveHost: HostResolver = defaultResolve,
): Promise<{ bytes: Buffer; mimeType: string }> {
  let current = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const url = await assertSafeDownloadUrl(current, resolveHost);
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new AnimationStudioError("unsafe_redirect");
      current = new URL(location, url).toString();
      continue;
    }
    if (!response.ok) throw new AnimationStudioError("download_failed");
    const mimeType = (response.headers.get("content-type") || "application/octet-stream")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!ALLOWED_TYPES.has(mimeType)) throw new AnimationStudioError("unsupported_media");
    const length = Number(response.headers.get("content-length") || "0");
    if (length > MAX_BYTES) throw new AnimationStudioError("download_too_large");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > MAX_BYTES) throw new AnimationStudioError("download_too_large");
    return { bytes: buffer, mimeType };
  }
  throw new AnimationStudioError("too_many_redirects");
}
