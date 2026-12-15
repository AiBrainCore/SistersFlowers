import { lookup } from "dns/promises";
import https from "https";
import { isIP } from "net";
import { AnimationStudioError } from "./errors";

export const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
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

export type DownloadResponse = {
  status: number;
  headers: { get(name: string): string | null };
  body: AsyncIterable<Uint8Array>;
  destroy?: () => void;
};

export type DownloadTransport = (input: {
  url: URL;
  pinnedAddress: string;
  family: 4 | 6;
  signal: AbortSignal;
}) => Promise<DownloadResponse>;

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

function mappedIpv4(address: string): string | null {
  const lower = address.toLowerCase().replace(/^\[|\]$/g, "");
  if (lower.startsWith("::ffff:")) {
    const rest = lower.slice("::ffff:".length);
    if (isIP(rest) === 4) return rest;
    const parts = rest.split(":");
    if (parts.length === 2 && parts.every((part) => /^[0-9a-f]{1,4}$/.test(part))) {
      const high = Number.parseInt(parts[0], 16);
      const low = Number.parseInt(parts[1], 16);
      return `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
    }
  }
  return null;
}

export function isBlockedAddress(address: string): boolean {
  const mapped = mappedIpv4(address) ?? address.replace(/^\[|\]$/g, "");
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
  const lower = mapped.toLowerCase();
  return (
    lower === "::1" ||
    lower === "::" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80") ||
    lower.startsWith("ff") ||
    lower.startsWith("::ffff:")
  );
}

function allowedHosts(): Set<string> | null {
  const raw = process.env.ANIMATION_STUDIO_DOWNLOAD_HOSTS?.trim();
  if (!raw) return null;
  return new Set(
    raw
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function resolveSafeDownloadTarget(
  raw: string,
  resolveHost: HostResolver = defaultResolve,
): Promise<{ url: URL; address: string; family: 4 | 6 }> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AnimationStudioError("unsafe_url");
  }
  if (url.protocol !== "https:") throw new AnimationStudioError("unsafe_url");
  if (url.username || url.password) throw new AnimationStudioError("unsafe_url");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal" ||
    host === "metadata"
  ) {
    throw new AnimationStudioError("unsafe_url");
  }
  const allow = allowedHosts();
  if (allow && !allow.has(host)) throw new AnimationStudioError("unsafe_url");

  const addresses = isIP(host) ? [host] : await resolveHost(host);
  if (!addresses.length) throw new AnimationStudioError("unsafe_url");
  for (const address of addresses) {
    if (isBlockedAddress(address)) throw new AnimationStudioError("unsafe_url");
  }
  const address = addresses[0];
  const family = isIP(mappedIpv4(address) ?? address) === 6 ? 6 : 4;
  return { url, address: mappedIpv4(address) && family === 4 ? mappedIpv4(address)! : address, family: family === 6 && !mappedIpv4(address) ? 6 : isIP(address) === 6 && !mappedIpv4(address) ? 6 : 4 };
}

export async function assertSafeDownloadUrl(
  raw: string,
  resolveHost: HostResolver = defaultResolve,
): Promise<URL> {
  const target = await resolveSafeDownloadTarget(raw, resolveHost);
  return target.url;
}

export async function readLimitedBody(
  body: AsyncIterable<Uint8Array>,
  maxBytes = MAX_DOWNLOAD_BYTES,
  destroy?: () => void,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of body) {
      const buf = Buffer.from(chunk);
      total += buf.byteLength;
      if (total > maxBytes) {
        destroy?.();
        throw new AnimationStudioError("download_too_large");
      }
      chunks.push(buf);
    }
  } catch (error) {
    destroy?.();
    throw error;
  }
  return Buffer.concat(chunks, total);
}

function normalizeAddress(address: string) {
  return (mappedIpv4(address) ?? address).toLowerCase();
}

const pinnedTransport: DownloadTransport = ({ url, pinnedAddress, family, signal }) =>
  new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: "https:",
        hostname: url.hostname,
        servername: url.hostname,
        port: url.port || 443,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: { host: url.host, accept: "*/*" },
        lookup: (_hostname, options, callback) => {
          const done = callback as (
            err: NodeJS.ErrnoException | null,
            address: string | Array<{ address: string; family: number }>,
            family?: number,
          ) => void;
          if (options && typeof options === "object" && "all" in options && options.all) {
            done(null, [{ address: pinnedAddress, family }]);
            return;
          }
          done(null, pinnedAddress, family);
        },
      },
      (response) => {
        resolve({
          status: response.statusCode || 0,
          headers: {
            get(name: string) {
              const value = response.headers[name.toLowerCase()];
              if (Array.isArray(value)) return value[0] ?? null;
              return value ?? null;
            },
          },
          body: response,
          destroy: () => {
            response.destroy();
            req.destroy();
          },
        });
      },
    );
    const onAbort = () => {
      req.destroy();
      reject(new AnimationStudioError("download_failed"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new AnimationStudioError("download_failed"));
    });
    req.on("socket", (socket) => {
      socket.on("connect", () => {
        const remote = socket.remoteAddress || "";
        if (normalizeAddress(remote) !== normalizeAddress(pinnedAddress)) {
          req.destroy();
          reject(new AnimationStudioError("unsafe_url"));
        }
      });
    });
    req.on("error", (error) => reject(error));
    req.end();
  });

export async function downloadProviderAsset(
  rawUrl: string,
  resolveHost: HostResolver = defaultResolve,
  transport: DownloadTransport = pinnedTransport,
  maxBytes = MAX_DOWNLOAD_BYTES,
  timeoutMs = 15_000,
): Promise<{ bytes: Buffer; mimeType: string }> {
  let current = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const target = await resolveSafeDownloadTarget(current, resolveHost);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await transport({
        url: target.url,
        pinnedAddress: target.address,
        family: target.family,
        signal: controller.signal,
      });
      if (response.status >= 300 && response.status < 400) {
        response.destroy?.();
        const location = response.headers.get("location");
        if (!location) throw new AnimationStudioError("unsafe_redirect");
        current = new URL(location, target.url).toString();
        continue;
      }
      if (response.status < 200 || response.status >= 300) {
        response.destroy?.();
        throw new AnimationStudioError("download_failed");
      }
      const mimeType = (response.headers.get("content-type") || "application/octet-stream")
        .split(";")[0]
        .trim()
        .toLowerCase();
      if (!ALLOWED_TYPES.has(mimeType)) {
        response.destroy?.();
        throw new AnimationStudioError("unsupported_media");
      }
      const lengthHeader = response.headers.get("content-length");
      if (lengthHeader && Number(lengthHeader) > maxBytes) {
        response.destroy?.();
        throw new AnimationStudioError("download_too_large");
      }
      const bytes = await readLimitedBody(response.body, maxBytes, response.destroy);
      return { bytes, mimeType };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new AnimationStudioError("too_many_redirects");
}
