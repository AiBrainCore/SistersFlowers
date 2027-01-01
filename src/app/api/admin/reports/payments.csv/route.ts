import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import {
  exportPaymentsReport,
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

  const batches = exportPaymentsReport({
    citySlug: city,
    from: from && !Number.isNaN(from.getTime()) ? from : null,
    to: to && !Number.isNaN(to.getTime()) ? to : null,
  });
  const encoder = new TextEncoder();
  let headerSent = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (!headerSent) {
          controller.enqueue(encoder.encode(`${paymentsReportToCsv([])}\n`));
          headerSent = true;
          return;
        }
        const batch = await batches.next();
        if (batch.done) {
          controller.close();
          return;
        }
        controller.enqueue(encoder.encode(
          `${paymentsReportToCsv(batch.value).split("\n").slice(1).join("\n")}\n`,
        ));
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      await batches.return(undefined);
    },
  });
  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sf-payments-report.csv"`,
    },
  });
}
