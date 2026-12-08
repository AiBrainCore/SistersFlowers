import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import {
  CANVA_SHEET_HEIGHT_MM,
  CANVA_SHEET_WIDTH_MM,
} from "@/lib/cards/geometry";
import {
  generateRasterSinglePassPdf,
  generateRasterTwoPassPdfs,
} from "@/lib/cards/raster-two-pass";
import { roleAtLeast } from "@/lib/staff-roles";

export const runtime = "nodejs";

const MAX_BYTES = 40 * 1024 * 1024;
const ALLOWED = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

function bytesToBase64(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64");
}

export async function POST(request: Request) {
  const staff = await getStaffSession();
  if (!staff || !roleAtLeast(staff.role, "manager")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: "file required" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "file too large (max 40 MB)" },
        { status: 400 },
      );
    }
    const mime = (file.type || "").toLowerCase();
    if (mime && !ALLOWED.has(mime)) {
      return NextResponse.json(
        { error: "use PNG, JPG, or WebP from Canva" },
        { status: 400 },
      );
    }

    const modeRaw = String(form.get("mode") || "two600").toLowerCase();
    const mode = modeRaw === "single355" ? "single355" : "two600";
    const gapRaw = Number(form.get("gapWidthMm"));
    const gapWidthMm = Number.isFinite(gapRaw) ? gapRaw : 1;
    const swapHalves = String(form.get("swapHalves") || "") === "1";
    const dpiRaw = Number(form.get("dpi"));
    const dpi = Number.isFinite(dpiRaw) && dpiRaw >= 72 ? dpiRaw : 300;

    const imageBuffer = Buffer.from(await file.arrayBuffer());
    const base =
      file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "canva-card";

    if (mode === "single355") {
      const result = await generateRasterSinglePassPdf({
        imageBuffer,
        dpi,
        pageWidthMm: CANVA_SHEET_WIDTH_MM,
        pageHeightMm: CANVA_SHEET_HEIGHT_MM,
      });
      return NextResponse.json({
        ok: true,
        mode,
        meta: result.meta,
        files: {
          single: {
            filename: `${base}-single-210x355.pdf`,
            base64: bytesToBase64(result.pdf),
          },
        },
      });
    }

    const result = await generateRasterTwoPassPdfs({
      imageBuffer,
      gapWidthMm,
      swapHalves,
      dpi,
      pageWidthMm: CANVA_SHEET_WIDTH_MM,
      pageHeightMm: CANVA_SHEET_HEIGHT_MM,
    });

    return NextResponse.json({
      ok: true,
      mode,
      meta: result.meta,
      files: {
        pass1: {
          filename: `${base}-pass1-210x355.pdf`,
          base64: bytesToBase64(result.pass1),
        },
        pass2: {
          filename: `${base}-pass2-210x355.pdf`,
          base64: bytesToBase64(result.pass2),
        },
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "split failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
