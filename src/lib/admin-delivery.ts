import { NextResponse } from "next/server";
import { getStaffSession, type StaffSession } from "@/lib/admin-auth";
import { exactDeliveryCitySlug } from "@/lib/delivery-engine/autocomplete-request";
import { roleAtLeast } from "@/lib/staff-roles";

export async function requireDeliveryStaff(): Promise<
  | { ok: true; staff: StaffSession }
  | { ok: false; response: NextResponse }
> {
  const staff = await getStaffSession();
  if (!staff || !roleAtLeast(staff.role, "florist")) {
    return {
      ok: false,
      response: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    };
  }
  return { ok: true, staff };
}

export function staffDeliveryCity(
  staff: StaffSession,
  requested: unknown,
):
  | { ok: true; citySlug: "dalat" | "danang" }
  | { ok: false; response: NextResponse } {
  const citySlug = exactDeliveryCitySlug(requested);
  if (!citySlug) {
    return {
      ok: false,
      response: NextResponse.json({ error: "city_required" }, { status: 400 }),
    };
  }
  if (staff.cityScope !== "both" && staff.cityScope !== citySlug) {
    return {
      ok: false,
      response: NextResponse.json({ error: "city_denied" }, { status: 403 }),
    };
  }
  return { ok: true, citySlug };
}
