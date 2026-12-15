import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { readPrivateObject } from "./storage";

/** Long enough for a queued provider fetch. Delivery still rejects expired or revoked grants. */
export const PROVIDER_GRANT_TTL_MS = 45 * 60 * 1000;
const GRANT_TTL_MS = PROVIDER_GRANT_TTL_MS;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
/** Delivery stays time-limited. A grant may be fetched a few times while the provider ingests it, then it is revoked. */
export const PROVIDER_GRANT_FETCH_LIMIT = 3;

function grantSecret() {
  return process.env.ANIMATION_PROVIDER_ASSET_SECRET?.trim() || "";
}

function providerOrigin() {
  const origin = process.env.ANIMATION_PROVIDER_ASSET_ORIGIN?.trim() || "";
  if (!origin.startsWith("https://")) return "";
  return origin.replace(/\/$/, "");
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function issueProviderAssetUrl(input: {
  assetId: string;
  requestId: string;
  seriesId: string;
  expectedSha256: string;
}) {
  const secret = grantSecret();
  const origin = providerOrigin();
  if (!secret || !origin) throw new AnimationStudioError("reference_url_unavailable");

  const asset = await prisma.animAsset.findUnique({ where: { id: input.assetId } });
  if (!asset || asset.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");
  if (!asset.approved || asset.visibility !== "private" || asset.kind !== "reference") {
    throw new AnimationStudioError("reference_not_approved_for_media");
  }
  if (!IMAGE_TYPES.has(asset.mimeType)) throw new AnimationStudioError("unsupported_media");
  if (asset.sha256 !== input.expectedSha256) throw new AnimationStudioError("reference_changed");
  if (asset.source === "mock") throw new AnimationStudioError("simulation_not_media");

  const bytes = await readPrivateObject(asset.storageKey);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== asset.sha256) throw new AnimationStudioError("reference_changed");

  const expiresAt = new Date(Date.now() + GRANT_TTL_MS);
  const nonce = randomBytes(16).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    assetId: asset.id,
    requestId: input.requestId,
    sha256: asset.sha256,
    exp: expiresAt.getTime(),
    nonce,
  })).toString("base64url");
  const token = `${payload}.${sign(payload, secret)}`;
  await prisma.animProviderAssetGrant.create({
    data: {
      tokenHash: hashToken(token),
      assetId: asset.id,
      requestId: input.requestId,
      sha256: asset.sha256,
      expiresAt,
    },
  });
  return `${origin}/api/animation/provider-assets/${token}`;
}

export async function readProviderAssetDelivery(token: string) {
  const secret = grantSecret();
  if (!secret || !token || token.length > 2000) throw new AnimationStudioError("not_found");
  const [payload, signature] = token.split(".");
  if (!payload || !signature) throw new AnimationStudioError("not_found");
  const expected = sign(payload, secret);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new AnimationStudioError("not_found");
  }
  let parsed: { assetId?: string; requestId?: string; sha256?: string; exp?: number };
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as typeof parsed;
  } catch {
    throw new AnimationStudioError("not_found");
  }
  const grant = await prisma.animProviderAssetGrant.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!grant || grant.revokedAt || grant.expiresAt.getTime() <= Date.now() || grant.fetchCount >= PROVIDER_GRANT_FETCH_LIMIT) {
    throw new AnimationStudioError("not_found");
  }
  if (grant.assetId !== parsed.assetId || grant.requestId !== parsed.requestId || grant.sha256 !== parsed.sha256) {
    throw new AnimationStudioError("not_found");
  }
  if (!parsed.exp || parsed.exp <= Date.now()) throw new AnimationStudioError("not_found");

  const asset = await prisma.animAsset.findUnique({ where: { id: grant.assetId } });
  if (!asset || !asset.approved || asset.visibility !== "private" || asset.sha256 !== grant.sha256) {
    throw new AnimationStudioError("not_found");
  }
  if (!IMAGE_TYPES.has(asset.mimeType)) throw new AnimationStudioError("not_found");
  const bytes = await readPrivateObject(asset.storageKey);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== grant.sha256) throw new AnimationStudioError("reference_changed");
  const claimed = await prisma.animProviderAssetGrant.updateMany({
    where: {
      id: grant.id,
      revokedAt: null,
      fetchCount: { lt: PROVIDER_GRANT_FETCH_LIMIT },
      expiresAt: { gt: new Date() },
    },
    data: {
      fetchCount: { increment: 1 },
      consumedAt: grant.consumedAt || new Date(),
    },
  });
  if (claimed.count !== 1) throw new AnimationStudioError("not_found");
  const fresh = await prisma.animProviderAssetGrant.findUnique({ where: { id: grant.id } });
  if (fresh && fresh.fetchCount >= PROVIDER_GRANT_FETCH_LIMIT) {
    await prisma.animProviderAssetGrant.updateMany({
      where: { id: grant.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  return { bytes, mimeType: asset.mimeType };
}

export async function revokeProviderAssetGrants(requestId: string) {
  await prisma.animProviderAssetGrant.updateMany({
    where: { requestId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
