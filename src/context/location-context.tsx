"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { CityPublic } from "@/lib/locations";
import { setActiveCityAction } from "@/app/actions/location";
import { useCart } from "@/context/cart-context";
import { storeCodeForCitySlug } from "@/lib/local-stores";

export type SetCityOptions = {
  /** When true and the tray has items, clear the cart after a successful switch. */
  clearCart?: boolean;
};

type LocationContextValue = {
  cities: CityPublic[];
  activeCity: CityPublic;
  acceptsOrders: boolean;
  pending: boolean;
  setCity: (slug: string, options?: SetCityOptions) => Promise<void>;
};

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({
  cities,
  activeCity,
  children,
}: {
  cities: CityPublic[];
  activeCity: CityPublic;
  children: ReactNode;
}) {
  const cart = useCart();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [city, setCityState] = useState(activeCity);

  // Stay in sync when the server tree refreshes after a city change.
  useEffect(() => {
    setCityState(activeCity);
  }, [activeCity]);

  const setCity = useCallback(
    async (slug: string, options?: SetCityOptions) => {
      if (slug === city.slug) return;
      const next = cities.find((item) => item.slug === slug);
      if (!next) return;

      const previous = city;
      const hadCartItems = cart.count > 0;
      const shouldClear = Boolean(options?.clearCart) && hadCartItems;

      // Optimistic UI — switcher updates immediately.
      setCityState(next);

      const result = await setActiveCityAction(slug, {
        hadCartItems: shouldClear,
      });
      if (!result.ok) {
        setCityState(previous);
        return;
      }

      if (shouldClear) {
        cart.clear();
      }

      // ?city= and store_code win over the cookie, so a switch must update the URL.
      const url = new URL(window.location.href);
      let urlChanged = false;
      if (url.searchParams.has("city") || /\/checkout\/?$/.test(url.pathname)) {
        url.searchParams.set("city", slug);
        urlChanged = true;
      }
      const nextStoreCode = storeCodeForCitySlug(slug);
      if (nextStoreCode && url.searchParams.has("store_code")) {
        url.searchParams.set("store_code", nextStoreCode);
        urlChanged = true;
      }
      if (nextStoreCode && url.searchParams.has("store")) {
        url.searchParams.set("store", nextStoreCode);
        urlChanged = true;
      }

      startTransition(() => {
        if (urlChanged) {
          router.replace(`${url.pathname}${url.search}${url.hash}`);
        }
        router.refresh();
      });
    },
    [cart, cities, city, router],
  );

  const value = useMemo(
    () => ({
      cities,
      activeCity: city,
      acceptsOrders: city.acceptsOrders,
      pending,
      setCity,
    }),
    [cities, city, pending, setCity],
  );

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error("useLocation must be used within LocationProvider");
  }
  return ctx;
}
