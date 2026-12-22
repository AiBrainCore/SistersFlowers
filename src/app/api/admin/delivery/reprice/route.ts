import { NextResponse } from "next/server";
import { requireDeliveryStaff } from "@/lib/admin-delivery";
import { readDeliveryQuote } from "@/lib/delivery-engine/quote";
import { repriceDeliveryQuote } from "@/lib/delivery-engine/reprice-request";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireDeliveryStaff();
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as {
    token?: string;
    subtotalVnd?: number;
  } | null;
  const quote = readDeliveryQuote(body?.token);
  if (
    quote &&
    auth.staff.cityScope !== "both" &&
    auth.staff.cityScope !== quote.citySlug
  ) {
    return NextResponse.json({ error: "city_denied" }, { status: 403 });
  }
  const result = await repriceDeliveryQuote({
    token: body?.token,
    subtotalVnd: Math.round(Number(body?.subtotalVnd) || 0),
  });
  return NextResponse.json(result.body, { status: result.status });
}
