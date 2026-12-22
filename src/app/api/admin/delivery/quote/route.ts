import { NextResponse } from "next/server";
import { requireDeliveryStaff, staffDeliveryCity } from "@/lib/admin-delivery";
import { quoteDeliveryAddress } from "@/lib/delivery-engine/quote-request";
import { allowDeliveryRequest } from "@/lib/delivery-engine/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireDeliveryStaff();
  if (!auth.ok) return auth.response;
  if (!allowDeliveryRequest(`admin-quote:${auth.staff.id}`, 24, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as {
    citySlug?: string;
    refId?: string;
    subtotalVnd?: number;
  } | null;
  const city = staffDeliveryCity(auth.staff, body?.citySlug);
  if (!city.ok) return city.response;
  if (!body?.refId) {
    return NextResponse.json({ error: "address_required" }, { status: 400 });
  }
  const result = await quoteDeliveryAddress({
    citySlug: city.citySlug,
    refId: body.refId,
    subtotalVnd: Math.round(Number(body.subtotalVnd) || 0),
  });
  return NextResponse.json(result.body, { status: result.status });
}
