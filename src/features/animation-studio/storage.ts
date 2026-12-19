import { constants } from "fs";
import { lstat, mkdir, open, realpath, unlink } from "fs/promises";
import path from "path";
import { AnimationStudioError } from "./errors";

const KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,180}$/;

export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
export const MAX_PRIVATE_READ_BYTES = 80 * 1024 * 1024;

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

export type PrivateObjectStore = {
  backend: "local" | "supabase";
  write(storageKey: string, bytes: Buffer): Promise<void>;
  read(storageKey: string, maxBytes?: number): Promise<Buffer>;
  stat(storageKey: string): Promise<{ byteSize: number }>;
  delete(storageKey: string): Promise<void>;
  publicUrl(): null;
};

async function writeLocalObject(storageKey: string, bytes: Buffer): Promise<void> {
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

async function statLocalObject(storageKey: string): Promise<{ byteSize: number }> {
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
  return { byteSize: stat.size };
}

async function readLocalObject(storageKey: string, maxBytes = MAX_PRIVATE_READ_BYTES): Promise<Buffer> {
  const info = await statLocalObject(storageKey);
  if (info.byteSize <= 0 || info.byteSize > maxBytes) {
    throw new AnimationStudioError("asset_too_large");
  }
  const full = resolveKey(storageKey);
  const handle = await open(full, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

async function deleteLocalObject(storageKey: string): Promise<void> {
  const full = resolveKey(storageKey);
  try {
    const stat = await lstat(full);
    if (stat.isSymbolicLink() || !stat.isFile()) return;
    await unlink(full);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

const localStore: PrivateObjectStore = {
  backend: "local",
  write: writeLocalObject,
  read: readLocalObject,
  stat: statLocalObject,
  delete: deleteLocalObject,
  publicUrl: () => null,
};

function assertStorageKey(storageKey: string) {
  if (!KEY_RE.test(storageKey) || storageKey.includes("..") || storageKey.startsWith("/")) {
    throw new AnimationStudioError("invalid_storage_key");
  }
}

/** A bucket is usable only when the storage API reports it as private. */
export function assertSupabaseBucketPrivate(bucket: { name?: string; public?: boolean | null } | null) {
  if (!bucket || bucket.public !== false) {
    throw new AnimationStudioError("storage_bucket_not_private");
  }
  if (bucket.name === "catalog") {
    throw new AnimationStudioError("storage_unconfigured");
  }
}

let verifiedPrivateBucket = "";

async function requirePrivateSupabaseBucket(bucket: string) {
  if (verifiedPrivateBucket === bucket) return;
  const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
  const client = createSupabaseAdminClient();
  if (!client) throw new AnimationStudioError("storage_unconfigured");
  const { data, error } = await client.storage.getBucket(bucket);
  if (error || !data) throw new AnimationStudioError("storage_unconfigured");
  assertSupabaseBucketPrivate({ name: data.name || bucket, public: data.public });
  verifiedPrivateBucket = bucket;
}

/**
 * Private Supabase bucket adapter. Objects stay private and are read with the service role.
 * The catalog bucket is not used. The bucket must be reported private before any read or write.
 */
function supabaseStore(): PrivateObjectStore {
  const bucket = process.env.ANIMATION_STUDIO_SUPABASE_BUCKET?.trim() || "";
  if (!bucket || bucket === "catalog") {
    throw new AnimationStudioError("storage_unconfigured");
  }
  return {
    backend: "supabase",
    publicUrl: () => null,
    async write(storageKey, bytes) {
      assertStorageKey(storageKey);
      await requirePrivateSupabaseBucket(bucket);
      const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const client = createSupabaseAdminClient();
      if (!client) throw new AnimationStudioError("storage_unconfigured");
      const { error } = await client.storage.from(bucket).upload(storageKey, bytes, {
        upsert: false,
        contentType: "application/octet-stream",
      });
      if (error) throw new AnimationStudioError("storage_write_failed");
    },
    async stat(storageKey) {
      assertStorageKey(storageKey);
      await requirePrivateSupabaseBucket(bucket);
      const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const client = createSupabaseAdminClient();
      if (!client) throw new AnimationStudioError("storage_unconfigured");
      const parts = storageKey.split("/");
      const name = parts.pop() || "";
      const prefix = parts.join("/");
      const { data, error } = await client.storage.from(bucket).list(prefix, { search: name, limit: 20 });
      if (error || !data) throw new AnimationStudioError("not_found");
      const found = data.find((item) => item.name === name);
      const size = found?.metadata && typeof found.metadata.size === "number" ? found.metadata.size : null;
      if (size == null) throw new AnimationStudioError("not_found");
      return { byteSize: size };
    },
    async read(storageKey, maxBytes = MAX_PRIVATE_READ_BYTES) {
      assertStorageKey(storageKey);
      const info = await this.stat(storageKey);
      if (info.byteSize <= 0 || info.byteSize > maxBytes) {
        throw new AnimationStudioError("asset_too_large");
      }
      const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const client = createSupabaseAdminClient();
      if (!client) throw new AnimationStudioError("storage_unconfigured");
      const { data, error } = await client.storage.from(bucket).download(storageKey);
      if (error || !data) throw new AnimationStudioError("not_found");
      const bytes = Buffer.from(await data.arrayBuffer());
      if (bytes.byteLength > maxBytes) throw new AnimationStudioError("asset_too_large");
      return bytes;
    },
    async delete(storageKey) {
      assertStorageKey(storageKey);
      await requirePrivateSupabaseBucket(bucket);
      const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
      const client = createSupabaseAdminClient();
      if (!client) throw new AnimationStudioError("storage_unconfigured");
      await client.storage.from(bucket).remove([storageKey]);
    },
  };
}

export function privateObjectStore(): PrivateObjectStore {
  const backend = process.env.ANIMATION_STUDIO_STORAGE_BACKEND?.trim() || "local";
  if (backend === "local") return localStore;
  if (backend === "supabase") return supabaseStore();
  throw new AnimationStudioError("storage_unconfigured");
}

export async function writePrivateObject(storageKey: string, bytes: Buffer): Promise<void> {
  await privateObjectStore().write(storageKey, bytes);
}

export async function readPrivateObject(storageKey: string, maxBytes = MAX_PRIVATE_READ_BYTES): Promise<Buffer> {
  return privateObjectStore().read(storageKey, maxBytes);
}

export async function statPrivateObject(storageKey: string): Promise<{ byteSize: number }> {
  return privateObjectStore().stat(storageKey);
}

export async function deletePrivateObject(storageKey: string): Promise<void> {
  await privateObjectStore().delete(storageKey);
}

/** Private assets are never given a public URL. */
export function publicUrlForAsset(): null {
  return privateObjectStore().publicUrl();
}
