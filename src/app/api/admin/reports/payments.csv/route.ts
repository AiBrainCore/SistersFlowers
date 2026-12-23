import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import {
  buildPaymentsReport,
  paymentsReportToCsv,
} from "@/lib/payments/reporting";
import { roleAtLeast } from "@/lib/staff-roles";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const staff = await getStaffSession();
  if (!staff || !roleAtLeast(staff.role, "manager")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  const { resolveAdminCityView, citySlugForAdminView } = await import(
    "@/lib/admin-city-context"
  );
  const city = citySlugForAdminView(
    resolveAdminCityView(staff.cityScope, url.searchParams.get("city")),
  );
  const fromRaw = url.searchParams.get("from");
  const toRaw = url.searchParams.get("to");
  const from = fromRaw ? new Date(fromRaw) : null;
  const to = toRaw ? new Date(toRaw) : null;

  const rows = await buildPaymentsReport({
    citySlug: city,
    from: from && !Number.isNaN(from.getTime()) ? from : null,
    to: to && !Number.isNaN(to.getTime()) ? to : null,
  });
  const csv = paymentsReportToCsv(rows);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sf-payments-report.csv"`,
    },
  });
}
