"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { ADMIN_CITY_COOKIE } from "@/lib/admin-city-context";
import { isAdminCityView } from "@/lib/admin-city-path";

export async function setAdminCityViewAction(formData: FormData) {
  const staff = await requireStaff();
  const requested = String(formData.get("city") || "all");
  const next = String(formData.get("next") || "/admin");
  const view =
    staff.cityScope === "both" && isAdminCityView(requested)
      ? requested
      : staff.cityScope === "both"
        ? "all"
        : staff.cityScope;
  const jar = await cookies();
  jar.set(ADMIN_CITY_COOKIE, view, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  const safeNext =
    next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
  redirect(safeNext);
}
