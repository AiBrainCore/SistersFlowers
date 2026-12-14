import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { canUseAnimationStudio } from "@/features/animation-studio/authz";
import { exportCreativePackage } from "@/features/animation-studio/creative";
import { isAnimationStudioEnabled } from "@/features/animation-studio/settings";
import { isCityScope } from "@/lib/staff-roles";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const staff = await getStaffSession();
  if (!staff || !canUseAnimationStudio(staff.role) || !isCityScope(staff.cityScope)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!(await isAnimationStudioEnabled())) {
    return NextResponse.json({ error: "module_disabled" }, { status: 404 });
  }
  const { id } = await context.params;
  try {
    const pack = await exportCreativePackage(id);
    return new NextResponse(JSON.stringify(pack, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "attachment; filename=\"creative-package.json\"",
      },
    });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
