import { constants } from "fs";
import { lstat, mkdir, open, realpath, unlink } from "fs/promises";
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

async function assertInsideRoot(full: string) {
  const root = animationStorageRoot();
  await mkdir(root, { recursive: true, mode: 0o700 });
  const rootStat = await lstat(root);
  if (rootStat.isSymbolicLink()) throw new AnimationStudioError("invalid_storage_key");
  const rootReal = await realpath(root);

  const relative = path.relative(root, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new AnimationStudioError("invalid_storage_key");
  }

  let cursor = root;
  const parts = relative.split(path.sep).filter(Boolean);
  for (const part of parts) {
    cursor = path.join(cursor, part);
    try {
      const stat = await lstat(cursor);
      if (stat.isSymbolicLink()) throw new AnimationStudioError("invalid_storage_key");
    } catch (error) {
      if (error instanceof AnimationStudioError) throw error;
      if ((error as NodeJS.ErrnoException).code === "ENOENT") break;
      throw error;
    }
  }

  const parent = path.dirname(full);
  try {
    const parentReal = await realpath(parent);
    if (parentReal !== rootReal && !parentReal.startsWith(rootReal + path.sep)) {
      throw new AnimationStudioError("invalid_storage_key");
    }
  } catch (error) {
    if (error instanceof AnimationStudioError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export async function writePrivateObject(storageKey: string, bytes: Buffer): Promise<void> {
  const full = resolveKey(storageKey);
  await mkdir(path.dirname(full), { recursive: true, mode: 0o700 });
  await assertInsideRoot(full);
  const handle = await open(
    full,
    constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
    0o600,
  );
  try {
    await handle.writeFile(bytes);
  } finally {
    await handle.close();
  }
  await assertInsideRoot(full);
}

export async function readPrivateObject(storageKey: string): Promise<Buffer> {
  const full = resolveKey(storageKey);
  await assertInsideRoot(full);
  const stat = await lstat(full);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new AnimationStudioError("invalid_storage_key");
  }
  const real = await realpath(full);
  const rootReal = await realpath(animationStorageRoot());
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
    throw new AnimationStudioError("invalid_storage_key");
  }
  const handle = await open(full, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

export async function deletePrivateObject(storageKey: string): Promise<void> {
  const full = resolveKey(storageKey);
  try {
    const stat = await lstat(full);
    if (stat.isSymbolicLink() || !stat.isFile()) return;
    await unlink(full);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

/** Private assets are never given a public URL. */
export function publicUrlForAsset(): null {
  return null;
}
