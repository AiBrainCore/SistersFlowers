import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { getPrivateAsset } from "@/features/animation-studio/catalog";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { readPrivateObject } from "@/features/animation-studio/storage";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const staff = await getStaffSession();
  if (!staff || !canUseAnimationStudio(staff.role)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!(await isAnimationStudioEnabled())) {
    return NextResponse.json({ error: "module_disabled" }, { status: 404 });
  }
  const { id } = await context.params;
  const asset = await getPrivateAsset(id);
  // Staff may preview private drafts and site-published assets.
  if (!asset || (asset.visibility !== "private" && asset.visibility !== "published")) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  try {
    const bytes = await readPrivateObject(asset.storageKey);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, max-age=60",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": asset.mimeType.startsWith("image/") ? "inline" : "attachment",
      },
    });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
