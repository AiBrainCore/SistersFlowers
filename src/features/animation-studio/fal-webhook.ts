import { createHash, createPublicKey, verify } from "crypto";
import { AnimationStudioError } from "./errors";

const JWKS_URL = "https://rest.fal.ai/.well-known/jwks.json";
const JWKS_CACHE_MS = 24 * 60 * 60 * 1000;
const MAX_SKEW_SEC = 300;

type Jwk = { x?: string; kty?: string; crv?: string };

let jwksCache: Jwk[] | null = null;
let jwksCacheAt = 0;
let jwksLoader: (() => Promise<Jwk[]>) | null = null;

export function setFalJwksLoaderForTests(loader: (() => Promise<Jwk[]>) | null) {
  jwksLoader = loader;
  jwksCache = null;
  jwksCacheAt = 0;
}

async function loadJwks(): Promise<Jwk[]> {
  if (jwksLoader) return jwksLoader();
  const now = Date.now();
  if (jwksCache && now - jwksCacheAt < JWKS_CACHE_MS) return jwksCache;
  const response = await fetch(JWKS_URL, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new AnimationStudioError("invalid_signature");
  const body = await response.json() as { keys?: Jwk[] };
  jwksCache = body.keys || [];
  jwksCacheAt = now;
  return jwksCache;
}

function ed25519Key(raw: Buffer) {
  const prefix = Buffer.from("302a300506032b6570032100", "hex");
  return createPublicKey({ key: Buffer.concat([prefix, raw]), format: "der", type: "spki" });
}

export async function verifyFalWebhookSignature(input: {
  requestId: string;
  userId: string;
  timestamp: string;
  signatureHex: string;
  body: Buffer;
  nowSec?: number;
}): Promise<boolean> {
  if (!input.requestId || !input.userId || !input.timestamp || !input.signatureHex) return false;
  const timestamp = Number(input.timestamp);
  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestamp) || Math.abs(nowSec - timestamp) > MAX_SKEW_SEC) return false;
  if (!/^[0-9a-fA-F]+$/.test(input.signatureHex) || input.signatureHex.length !== 128) return false;
  const message = Buffer.from([
    input.requestId,
    input.userId,
    input.timestamp,
    createHash("sha256").update(input.body).digest("hex"),
  ].join("\n"), "utf8");
  const signature = Buffer.from(input.signatureHex, "hex");
  const keys = await loadJwks();
  for (const key of keys) {
    if (typeof key.x !== "string") continue;
    try {
      const raw = Buffer.from(key.x, "base64url");
      if (raw.length !== 32) continue;
      if (verify(null, message, ed25519Key(raw), signature)) return true;
    } catch {
      continue;
    }
  }
  return false;
}
