import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";

const PROVIDER = "fal";

export function secretsEncryptionReady(): boolean {
  return (process.env.ANIMATION_SECRETS_KEY?.trim() || "").length >= 32;
}

function encryptionKey(salt: Buffer): Buffer {
  const raw = process.env.ANIMATION_SECRETS_KEY?.trim() || "";
  if (raw.length < 32) throw new AnimationStudioError("secrets_key_missing");
  return scryptSync(raw, salt, 32);
}

export function encryptProviderSecret(plain: string): {
  ciphertext: string;
  iv: string;
  authTag: string;
  salt: string;
} {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(salt), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    salt: salt.toString("base64"),
  };
}

export function decryptProviderSecret(input: {
  ciphertext: string;
  iv: string;
  authTag: string;
  salt: string;
}): string {
  const salt = Buffer.from(input.salt, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(salt), Buffer.from(input.iv, "base64"));
  decipher.setAuthTag(Buffer.from(input.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(input.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function normalizeKey(value: string): string {
  const key = value.trim();
  if (key.length < 16 || key.length > 400 || /\s/.test(key)) {
    throw new AnimationStudioError("invalid_provider_key");
  }
  return key;
}

export async function falSecretStatus() {
  const row = await prisma.animProviderSecret.findUnique({ where: { provider: PROVIDER } });
  return {
    encryptionReady: secretsEncryptionReady(),
    stored: Boolean(row),
    updatedAt: row?.updatedAt?.toISOString() || "",
    source: row ? "encrypted_store" : process.env.FAL_KEY?.trim() ? "server_env" : "missing",
  };
}

async function readStoredFalKey(): Promise<string | null> {
  const row = await prisma.animProviderSecret.findUnique({ where: { provider: PROVIDER } });
  if (!row) return null;
  if (!secretsEncryptionReady()) throw new AnimationStudioError("secrets_key_missing");
  try {
    return decryptProviderSecret(row);
  } catch (error) {
    if (error instanceof AnimationStudioError) throw error;
    throw new AnimationStudioError("secret_unreadable");
  }
}

/** Server-only credential. Never return this value to a page, log, or audit record. */
export async function readFalCredential(): Promise<string> {
  const stored = await readStoredFalKey();
  if (stored) return stored;
  return process.env.FAL_KEY?.trim() || "";
}

export async function saveFalProviderKey(plain: string, staffId: string) {
  if (!secretsEncryptionReady()) throw new AnimationStudioError("secrets_key_missing");
  const key = normalizeKey(plain);
  const encrypted = encryptProviderSecret(key);
  const existing = await prisma.animProviderSecret.findUnique({ where: { provider: PROVIDER } });
  await prisma.animProviderSecret.upsert({
    where: { provider: PROVIDER },
    create: {
      provider: PROVIDER,
      ...encrypted,
      updatedByStaffId: staffId,
    },
    update: {
      ...encrypted,
      updatedByStaffId: staffId,
    },
  });
  await prisma.animStudioSetting.updateMany({
    where: { id: "default" },
    data: {
      paidGenerationEnabled: false,
      paidMediaEnabled: false,
      paidVoiceEnabled: false,
      paidLipSyncEnabled: false,
    },
  });
  return { replaced: Boolean(existing) };
}

export async function removeFalProviderKey() {
  await prisma.animProviderSecret.deleteMany({ where: { provider: PROVIDER } });
}
