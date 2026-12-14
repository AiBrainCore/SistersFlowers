import { createHash } from "crypto";
import { readdir, readFile, stat } from "fs/promises";
import path from "path";
import { AnimationStudioError } from "./errors";

export type PrivateImagePlanItem = {
  relativePath: string;
  sha256: string;
  origin: "original" | "candidate";
  status: "candidate";
  imported: false;
  approved: false;
};

function assertOutsideRepo(directory: string) {
  const resolved = path.resolve(directory);
  const repo = path.resolve(process.cwd());
  if (resolved === repo || resolved.startsWith(repo + path.sep)) {
    throw new AnimationStudioError("private_pack_must_stay_outside_repo");
  }
  return resolved;
}

async function walkPngs(root: string, current = root): Promise<string[]> {
  const entries = await readdir(current, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(current, entry.name);
    if (entry.isDirectory()) files.push(...(await walkPngs(root, full)));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".png")) files.push(full);
  }
  return files;
}

/**
 * Inventory a private character pack for owner selection.
 * This does not copy files into Git, store them, or mark them approved.
 */
export async function planPrivateImageImport(directory: string): Promise<{
  directory: string;
  items: PrivateImagePlanItem[];
  imported: false;
  approved: false;
}> {
  const root = assertOutsideRepo(directory);
  const info = await stat(root);
  if (!info.isDirectory()) throw new AnimationStudioError("not_found");
  const files = await walkPngs(root);
  const items: PrivateImagePlanItem[] = [];
  for (const file of files) {
    const bytes = await readFile(file);
    if (bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
      throw new AnimationStudioError("unsupported_media");
    }
    const relativePath = path.relative(root, file);
    items.push({
      relativePath,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      origin: relativePath.startsWith("legacy_v1") ? "original" : "candidate",
      status: "candidate",
      imported: false,
      approved: false,
    });
  }
  return { directory: root, items, imported: false, approved: false };
}
