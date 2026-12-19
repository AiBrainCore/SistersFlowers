import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { readFileSync } from "fs";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";

const PROVIDER = "fal";
const DEFAULT_SECRETS_FILE = "/etc/sisters-flowers/animation-secrets.env";

function fileSecretsKey(): string {
  const path = process.env.ANIMATION_SECRETS_KEY_FILE?.trim() || DEFAULT_SECRETS_FILE;
  try {
    const text = readFileSync(path, "utf8");
    const line = text.split("\n").find((row) => row.startsWith("ANIMATION_SECRETS_KEY="));
    if (!line) return "";
    return line.slice("ANIMATION_SECRETS_KEY=".length).trim().replace(/^["']|["']$/g, "");
  } catch {
    return "";
  }
}

function secretsMaterial(): string {
  const fromEnv = process.env.ANIMATION_SECRETS_KEY?.trim() || "";
  if (fromEnv) return fromEnv;
  return fileSecretsKey();
}

export function secretsEncryptionReady(): boolean {
  return secretsMaterial().length >= 32;
}

function encryptionKey(salt: Buffer): Buffer {
  const raw = secretsMaterial();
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

const paidOff = {
  paidGenerationEnabled: false,
  paidMediaEnabled: false,
  paidVoiceEnabled: false,
  paidLipSyncEnabled: false,
  publishingEnabled: false,
};

export async function falSecretStatus() {
  const row = await prisma.animProviderSecret.findUnique({ where: { provider: PROVIDER } });
  const stored = Boolean(row && !row.revoked);
  const fallbackAllowed = !row;
  return {
    encryptionReady: secretsEncryptionReady(),
    stored,
    updatedAt: stored ? row?.updatedAt?.toISOString() || "" : "",
    source: stored ? "encrypted_store" : fallbackAllowed && process.env.FAL_KEY?.trim() ? "server_env" : "missing",
  };
}

async function readStoredFalKey(): Promise<string | null> {
  const row = await prisma.animProviderSecret.findUnique({ where: { provider: PROVIDER } });
  if (!row || row.revoked) return row?.revoked ? "" : null;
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
  if (stored === "") return "";
  return process.env.FAL_KEY?.trim() || "";
}

export async function saveFalProviderKey(plain: string, staffId: string) {
  if (!secretsEncryptionReady()) throw new AnimationStudioError("secrets_key_missing");
  const key = normalizeKey(plain);
  const encrypted = encryptProviderSecret(key);
  const existing = await prisma.animProviderSecret.findUnique({ where: { provider: PROVIDER } });
  await prisma.$transaction(async (tx) => {
    await tx.animProviderSecret.upsert({
      where: { provider: PROVIDER },
      create: {
        provider: PROVIDER,
        ...encrypted,
        revoked: false,
        updatedByStaffId: staffId,
      },
      update: {
        ...encrypted,
        revoked: false,
        updatedByStaffId: staffId,
      },
    });
    await tx.animStudioSetting.upsert({
      where: { id: "default" },
      create: { id: "default", ...paidOff },
      update: { ...paidOff, updatedByStaffId: staffId },
    });
  });
  return { replaced: Boolean(existing && !existing.revoked) };
}

export async function removeFalProviderKey(staffId?: string) {
  await prisma.$transaction(async (tx) => {
    await tx.animProviderSecret.upsert({
      where: { provider: PROVIDER },
      create: {
        provider: PROVIDER,
        ciphertext: "",
        iv: "",
        authTag: "",
        salt: "",
        revoked: true,
        updatedByStaffId: staffId,
      },
      update: {
        ciphertext: "",
        iv: "",
        authTag: "",
        salt: "",
        revoked: true,
        updatedByStaffId: staffId,
      },
    });
    await tx.animStudioSetting.upsert({
      where: { id: "default" },
      create: { id: "default", ...paidOff },
      update: { ...paidOff, ...(staffId ? { updatedByStaffId: staffId } : {}) },
    });
  });
}
