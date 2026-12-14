import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mkdtemp, mkdir, symlink, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import sharp from "sharp";
import {
  downloadProviderAsset,
  isBlockedAddress,
  readLimitedBody,
  resolveSafeDownloadTarget,
  type DownloadTransport,
} from "./download";
import { validateAssetBytes, sniffMediaType } from "./media-validate";
import { canTransition } from "./state-machine";
import { readPrivateObject, writePrivateObject } from "./storage";

describe("animation studio audit security", () => {
  it("keeps approved paid jobs out of the executable queue", () => {
    assert.equal(canTransition("awaiting_approval", "queued"), false);
    assert.equal(canTransition("awaiting_approval", "approved_pending_activation"), true);
    assert.equal(canTransition("approved_pending_activation", "queued"), false);
    assert.equal(canTransition("approved_pending_activation", "reserved"), false);
  });

  it("blocks IPv4-mapped loopback addresses", () => {
    assert.equal(isBlockedAddress("::ffff:127.0.0.1"), true);
    assert.equal(isBlockedAddress("::ffff:7f00:1"), true);
    assert.equal(isBlockedAddress("::ffff:8.8.8.8"), false);
    assert.equal(isBlockedAddress("::ffff:a00:1"), true);
  });

  it("pins the address that passed validation", async () => {
    let calls = 0;
    const target = await resolveSafeDownloadTarget("https://cdn.example/a.png", async () => {
      calls += 1;
      return calls === 1 ? ["8.8.8.8"] : ["127.0.0.1"];
    });
    assert.equal(target.address, "8.8.8.8");
    assert.equal(calls, 1);
  });

  it("connects with the pinned address even if DNS would later rebind", async () => {
    let calls = 0;
    const seen: string[] = [];
    const transport: DownloadTransport = async (input) => {
      seen.push(input.pinnedAddress);
      return {
        status: 200,
        headers: { get: (name) => (name === "content-type" ? "image/png" : null) },
        body: (async function* () {
          yield Buffer.from([0x89, 0x50, 0x4e, 0x47]);
        })(),
      };
    };
    const result = await downloadProviderAsset(
      "https://cdn.example/a.png",
      async () => {
        calls += 1;
        return calls === 1 ? ["8.8.8.8"] : ["127.0.0.1"];
      },
      transport,
    );
    assert.deepEqual(seen, ["8.8.8.8"]);
    assert.equal(result.bytes.byteLength, 4);
    assert.equal(calls, 1);
  });

  it("rejects a redirect onto a private address", async () => {
    const transport: DownloadTransport = async () => ({
      status: 302,
      headers: { get: (name) => (name === "location" ? "https://internal.example/secret" : null) },
      body: (async function* () {})(),
    });
    await assert.rejects(
      () =>
        downloadProviderAsset(
          "https://cdn.example/a.png",
          async (hostname) => (hostname === "internal.example" ? ["127.0.0.1"] : ["8.8.8.8"]),
          transport,
        ),
      (error: unknown) => error instanceof Error && "code" in error && (error as { code: string }).code === "unsafe_url",
    );
  });

  it("aborts a chunked body that exceeds the byte cap", async () => {
    let pulled = 0;
    let destroyed = false;
    async function* chunks() {
      for (let i = 0; i < 8; i += 1) {
        pulled += 1;
        yield Buffer.alloc(8, 1);
      }
    }
    await assert.rejects(
      () => readLimitedBody(chunks(), 20, () => {
        destroyed = true;
      }),
      (error: unknown) => error instanceof Error && "code" in error && (error as { code: string }).code === "download_too_large",
    );
    assert.equal(destroyed, true);
    assert.ok(pulled < 8);
  });

  it("rejects SVG and mismatched image bytes", async () => {
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    assert.equal(sniffMediaType(svg), "text/plain");
    await assert.rejects(() => validateAssetBytes(svg, "image/png"));
    await assert.rejects(() => validateAssetBytes(svg, "text/plain"));
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: "#C24712" },
    })
      .png()
      .toBuffer();
    assert.equal(await validateAssetBytes(png, "image/png"), "image/png");
    await assert.rejects(() => validateAssetBytes(png, "image/jpeg"));
  });

  it("refuses to follow a symlink under the storage root", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "sf-anim-link-"));
    process.env.ANIMATION_STUDIO_STORAGE_DIR = root;
    await mkdir(path.join(root, "private"), { recursive: true });
    const outside = path.join(root, "outside.txt");
    await writeFile(outside, "secret");
    await symlink(outside, path.join(root, "private", "escape"));
    await assert.rejects(() => readPrivateObject("private/escape"));
    await writePrivateObject("private/ok", Buffer.from("stored"));
    const stored = await readPrivateObject("private/ok");
    assert.equal(stored.toString("utf8"), "stored");
  });
});
