"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { setAdminCityViewAction } from "@/app/admin/city-context-actions";
import {
  adminCityReturnPath,
  type AdminCityView,
} from "@/lib/admin-city-path";

export function AdminCityBar({
  view,
  canSwitch,
  labels,
}: {
  view: AdminCityView;
  canSwitch: boolean;
  labels: {
    all: string;
    danang: string;
    dalat: string;
    group: string;
  };
}) {
  const pathname = usePathname() || "/admin";
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const queryCity = searchParams.get("city");
  const selected =
    queryCity === "all" || queryCity === "danang" || queryCity === "dalat"
      ? queryCity
      : view;
  if (!canSwitch) return null;
  const options: Array<{ id: AdminCityView; label: string }> = [
    { id: "all", label: labels.all },
    { id: "danang", label: labels.danang },
    { id: "dalat", label: labels.dalat },
  ];
  return (
    <div className="admin-city-bar" role="group" aria-label={labels.group}>
      <div>
        {options.map((option) => (
          <form key={option.id} action={setAdminCityViewAction}>
            <input type="hidden" name="city" value={option.id} />
            <input
              type="hidden"
              name="next"
              value={adminCityReturnPath(pathname, search, option.id)}
            />
            <button
              type="submit"
              aria-pressed={selected === option.id}
              className={selected === option.id ? "admin-btn" : "admin-btn secondary"}
            >
              {option.label}
            </button>
          </form>
        ))}
      </div>
    </div>
  );
}
