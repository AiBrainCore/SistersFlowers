import { NextResponse } from "next/server";
import { requireDeliveryStaff, staffDeliveryCity } from "@/lib/admin-delivery";
import { searchDeliveryAddresses } from "@/lib/delivery-engine/autocomplete-request";
import { allowDeliveryRequest } from "@/lib/delivery-engine/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireDeliveryStaff();
  if (!auth.ok) return auth.response;
  if (!allowDeliveryRequest(`admin-ac:${auth.staff.id}`, 40, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as {
    text?: string;
    citySlug?: string;
  } | null;
  const city = staffDeliveryCity(auth.staff, body?.citySlug);
  if (!city.ok) return city.response;
  const result = await searchDeliveryAddresses({
    text: body?.text || "",
    citySlug: city.citySlug,
  });
  return NextResponse.json(result.body, { status: result.status });
}
