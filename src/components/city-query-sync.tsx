"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useLocation } from "@/context/location-context";
import { isCityQuerySlug } from "@/lib/city-slugs";
import { readStoreRequest } from "@/lib/local-stores";

/**
 * Soft-nav footer SEO links (`?city=dalat`) must flip Delivering in + catalog.
 * Layout often stays mounted, so cookie/header alone is not enough — sync here.
 */
export function CityQuerySync() {
  const searchParams = useSearchParams();
  const { activeCity, setCity, cities, pending } = useLocation();
  const applyingRef = useRef(false);
  const syncedUrlCity = useRef<string | null>(null);

  useEffect(() => {
    const storeRequest = readStoreRequest({
      store_code: searchParams.get("store_code"),
      store: searchParams.get("store"),
    });
    // An unknown store code must not fall through to the cookie city.
    if (storeRequest.kind === "invalid") return;
    const raw =
      storeRequest.kind === "valid"
        ? storeRequest.citySlug
        : searchParams.get("city")?.trim().toLowerCase() || "";
    if (!isCityQuerySlug(raw)) return;
    // Apply a URL city once. A later pending toggle must not restore the old
    // ?city= while the customer is switching to the other studio.
    if (syncedUrlCity.current === raw) return;
    if (raw === activeCity.slug) {
      syncedUrlCity.current = raw;
      return;
    }
    if (pending || applyingRef.current) return;
    if (!cities.some((city) => city.slug === raw)) return;

    syncedUrlCity.current = raw;
    applyingRef.current = true;
    void setCity(raw).finally(() => {
      applyingRef.current = false;
    });
  }, [searchParams, activeCity.slug, setCity, cities, pending]);

  return null;
}
