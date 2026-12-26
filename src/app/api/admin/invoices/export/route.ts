import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { canViewFinance } from "@/lib/invoices/access";
import { loadInvoiceRegistry, parseRegistryFilters } from "@/lib/invoices/registry";
import { accountingEventsCsv, accountingOrdersCsv } from "@/lib/invoices/accounting";
import { writeStaffAudit } from "@/lib/staff-audit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const staff = await getStaffSession();
  if (!staff) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!canViewFinance(staff.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const url = new URL(request.url);
  const filters = parseRegistryFilters(url.searchParams);
  const { rows, truncated } = await loadInvoiceRegistry(staff, filters);
  if (truncated) return NextResponse.json({ error: "too_many_orders" }, { status: 413 });
  const events = url.searchParams.get("format") === "events";
  const body = events ? accountingEventsCsv(rows) : accountingOrdersCsv(rows);
  await writeStaffAudit({
    staff,
    action: "finance.export",
    entityType: "finance",
    summary: `Exported ${rows.length} orders for accounting`,
    meta: { format: events ? "events" : "orders", count: rows.length },
  });
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sisters-flowers-${events ? "financial-events" : "accounting"}-${date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
