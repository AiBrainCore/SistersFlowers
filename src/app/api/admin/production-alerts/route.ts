import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { canAccessSection } from "@/lib/staff-roles";
import { listProductionAlerts } from "@/lib/order-production-alerts";
import { readAdminCityView } from "@/lib/admin-city-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const staff = await getStaffSession();
  if (!staff || !canAccessSection(staff.role, "orders")) {
    return NextResponse.json({ ok: false, error: "auth" }, { status: 401 });
  }

  const cityView = await readAdminCityView(staff.cityScope);
  const cityScope =
    staff.cityScope === "both"
      ? cityView === "all"
        ? "both"
        : cityView
      : staff.cityScope;
  const alerts = await listProductionAlerts({ cityScope, limit: 40 });
  const rank = { reminder: 1, urgent: 2, critical: 3 } as const;
  const worst = alerts.reduce<(typeof alerts)[number]["severity"] | null>(
    (current, alert) =>
      !current || rank[alert.severity] > rank[current] ? alert.severity : current,
    null,
  );

  return NextResponse.json({
    ok: true,
    count: alerts.length,
    worst,
  });
}
