export type AdminCityView = "all" | "danang" | "dalat";

export function isAdminCityView(value: string | null | undefined): value is AdminCityView {
  return value === "all" || value === "danang" || value === "dalat";
}

/** Stay on the current admin page and make the city choice explicit, including All. */
export function adminCityReturnPath(
  pathname: string | null | undefined,
  search: string | null | undefined,
  city: AdminCityView,
) {
  const path =
    pathname && pathname.startsWith("/admin") && !pathname.startsWith("//")
      ? pathname
      : "/admin";
  const params = new URLSearchParams(
    search?.startsWith("?") ? search.slice(1) : search || "",
  );
  params.set("city", city);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
