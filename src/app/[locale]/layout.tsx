import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Locale } from "@/i18n/config";
import { isLocale, locales } from "@/i18n/config";
import { listActiveCategories } from "@/lib/categories";
import { listCities } from "@/lib/locations";
import { getStorefrontDictionary } from "@/lib/storefront";
import { CartProvider } from "@/context/cart-context";
import { LocationProvider } from "@/context/location-context";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { CartDrawerRoot } from "@/components/cart-drawer-root";
import { LocationBanner } from "@/components/location-banner";
import { LocaleHtmlLang } from "@/components/locale-html-lang";
import { CityQuerySync } from "@/components/city-query-sync";
import { IvoryRoot } from "@/components/ivory/IvoryRoot";
import { WebMcpTools } from "@/components/webmcp-tools";
import { CookieConsent } from "@/components/cookie-consent";
import { GoogleCustomerReviewsBadge } from "@/components/google-customer-reviews-badge";
export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // Messenger webview is a dedicated focused route, not the normal storefront.
  if ([`/${locale}/ivory-guide`,`/${locale}/ivory-flower-rush`].includes((await headers()).get("x-pathname")?.replace(/\/$/,"")||"")) return <>{children}<CookieConsent locale={locale as Locale} standalone /></>;
  const [{ dictionary, activeCity }, categories, cities] = await Promise.all([
    getStorefrontDictionary(locale as Locale),
    listActiveCategories(),
    listCities(),
  ]);

  return (
    <CartProvider>
      <LocationProvider cities={cities} activeCity={activeCity}>
        <Suspense fallback={null}>
          <CityQuerySync />
        </Suspense>
        <LocaleHtmlLang locale={locale as Locale} />
        <div className="flex min-h-full flex-col">
          <SiteHeader
            locale={locale as Locale}
            dictionary={dictionary}
            occasions={categories}
          />
          <LocationBanner
            locale={locale as Locale}
            dictionary={dictionary}
          />
          <main className="flex-1">{children}</main>
          <SiteFooter
            locale={locale as Locale}
            dictionary={dictionary}
          />
          <CartDrawerRoot locale={locale as Locale} dictionary={dictionary} />
          <IvoryRoot locale={locale as Locale} dictionary={dictionary} />
          <WebMcpTools locale={locale as Locale} />
          <GoogleCustomerReviewsBadge />
          <CookieConsent locale={locale as Locale} />
        </div>
      </LocationProvider>
    </CartProvider>
  );
}
