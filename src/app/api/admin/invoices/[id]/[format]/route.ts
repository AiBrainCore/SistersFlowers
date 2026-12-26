import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { canViewFinance, findFinanceOrder } from "@/lib/invoices/access";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; format: string }> },
) {
  const staff = await getStaffSession();
  if (!staff) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!canViewFinance(staff.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id, format } = await context.params;
  if (format !== "pdf" && format !== "xml") return NextResponse.json({ error: "not_found" }, { status: 404 });
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    select: { id: true, orderId: true, sellerId: true, mode: true, pdfData: true, xmlData: true },
  });
  if (!invoice || invoice.mode !== "official") return NextResponse.json({ error: "not_found" }, { status: 404 });
  const order = await findFinanceOrder(staff, invoice.orderId);
  if (!order || order.sellerId !== invoice.sellerId) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const content = format === "pdf" ? invoice.pdfData : invoice.xmlData;
  if (!content) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return new NextResponse(typeof content === "string" ? content : new Uint8Array(content), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="invoice-${invoice.id.replace(/[^a-zA-Z0-9_-]/g, "")}.${format}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
