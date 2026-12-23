import { cookies } from "next/headers";
import type { CityScope } from "@/lib/staff-roles";

export const ADMIN_CITY_COOKIE = "sf_admin_city";
export type AdminCityView = "all" | "danang" | "dalat";

export function isAdminCityView(value: string | null | undefined): value is AdminCityView {
  return value === "all" || value === "danang" || value === "dalat";
}

/** Staff cityScope stays the authorization boundary. The cookie is only a view filter. */
export function resolveAdminCityView(
  staffScope: CityScope,
  requested?: string | null,
): AdminCityView {
  if (staffScope === "danang" || staffScope === "dalat") return staffScope;
  if (requested === "danang" || requested === "dalat" || requested === "all") {
    return requested;
  }
  return "all";
}

export async function readAdminCityView(staffScope: CityScope): Promise<AdminCityView> {
  if (staffScope === "danang" || staffScope === "dalat") return staffScope;
  const jar = await cookies();
  return resolveAdminCityView(staffScope, jar.get(ADMIN_CITY_COOKIE)?.value);
}

export function citySlugForAdminView(view: AdminCityView): string | null {
  return view === "all" ? null : view;
}
