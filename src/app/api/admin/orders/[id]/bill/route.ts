import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { billPdfFilename } from "@/lib/payments/order-bill";
import { loadOrderBillForStaff } from "@/lib/payments/order-bill-access";
import { renderOrderBillPdf } from "@/lib/payments/order-bill-pdf";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const staff = await getStaffSession();
  if (!staff) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (staff.role === "accountant") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await context.params;
  const bill = await loadOrderBillForStaff(id, staff.cityScope);
  if (!bill) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const pdf = await renderOrderBillPdf(bill);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${billPdfFilename(bill)}"`,
    },
  });
}
