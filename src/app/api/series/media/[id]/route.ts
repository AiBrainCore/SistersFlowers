import { NextResponse } from "next/server";
import { getPublishedPublicAsset } from "@/features/animation-studio/series-publishing";
import { readPrivateObject } from "@/features/animation-studio/storage";

export const runtime = "nodejs";

/** Public media for published series only. Unpublished assets stay private. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const asset = await getPublishedPublicAsset(id);
  if (!asset) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  try {
    const bytes = await readPrivateObject(asset.storageKey, 80 * 1024 * 1024);
    const inline = asset.mimeType.startsWith("image/") || asset.mimeType.startsWith("video/") || asset.mimeType.startsWith("text/");
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": inline ? "inline" : "attachment",
      },
    });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
