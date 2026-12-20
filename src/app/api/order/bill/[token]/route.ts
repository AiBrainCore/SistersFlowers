import { NextResponse } from "next/server";
import { billPdfFilename, loadOrderBillByToken } from "@/lib/payments/order-bill";
import { renderOrderBillPdf } from "@/lib/payments/order-bill-pdf";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const bill = await loadOrderBillByToken(token);
  if (!bill) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const pdf = await renderOrderBillPdf(bill);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${billPdfFilename(bill)}"`,
    },
  });
}
