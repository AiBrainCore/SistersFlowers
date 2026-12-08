import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getStaffSession } from "@/lib/admin-auth";
import { isLocale, type Locale } from "@/i18n/config";
import { workshopAbsoluteUrl } from "@/lib/workshops/format";
import { roleAtLeast } from "@/lib/staff-roles";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const staff = await getStaffSession();
  if (!staff || !roleAtLeast(staff.role, "manager")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const slug = String(searchParams.get("slug") || "").trim();
  const localeRaw = String(searchParams.get("locale") || "en");
  const locale: Locale = isLocale(localeRaw) ? localeRaw : "en";
  if (!slug) {
    return NextResponse.json({ error: "slug required" }, { status: 400 });
  }
  const url = workshopAbsoluteUrl(locale, slug);
  const png = await QRCode.toBuffer(url, {
    type: "png",
    width: 512,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="workshop-${slug}-qr.png"`,
      "Cache-Control": "no-store",
    },
  });
}
