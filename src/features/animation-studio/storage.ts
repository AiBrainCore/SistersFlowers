import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { AnimationStudioError } from "./errors";

const KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,180}$/;

export function animationStorageRoot(): string {
  const configured = process.env.ANIMATION_STUDIO_STORAGE_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), ".data", "animation-studio");
}

function resolveKey(storageKey: string): string {
  if (!KEY_RE.test(storageKey) || storageKey.includes("..") || storageKey.startsWith("/")) {
    throw new AnimationStudioError("invalid_storage_key");
  }
  const root = animationStorageRoot();
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(root + path.sep) && full !== root) {
    throw new AnimationStudioError("invalid_storage_key");
  }
  return full;
}

export async function writePrivateObject(storageKey: string, bytes: Buffer): Promise<void> {
  const full = resolveKey(storageKey);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes, { mode: 0o600 });
}

export async function readPrivateObject(storageKey: string): Promise<Buffer> {
  return readFile(resolveKey(storageKey));
}

/** Private assets are never given a public URL. */
export function publicUrlForAsset(): null {
  return null;
}
