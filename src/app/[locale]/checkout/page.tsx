import { cookies } from "next/headers";
import { IVORY_ORDER_COOKIE } from "@/features/ivory/service-hours";
import { getIvoryServiceHours } from "@/features/ivory/service-hours-server";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { CheckoutForm } from "@/components/checkout-form";
import {
  getDeliveryConfig,
  listActiveDeliveryZones,
} from "@/lib/delivery-settings";
import { getActiveCity, resolveActiveCity } from "@/lib/locations";
import { isCityQuerySlug } from "@/lib/city-slugs";
import { readStoreRequest } from "@/lib/local-stores";
import { getCurrentCustomer } from "@/lib/customer-session";

export const dynamic = "force-dynamic";

function formatCheckoutPhone(phone: string | null | undefined) {
  if (!phone) return undefined;
  if (phone.startsWith("84") && phone.length >= 10) {
    return `0${phone.slice(2)}`;
  }
  return phone;
}

export default async function CheckoutPage({
  params,
  searchParams,
}: PageProps<"/[locale]/checkout">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const query = await searchParams;
  const store = readStoreRequest({ store_code: query.store_code, store: query.store });
  const explicitCity = store.kind === "valid" ? store.citySlug
    : store.kind === "none" && typeof query.city === "string" && isCityQuerySlug(query.city) ? query.city : null;
  const city = explicitCity ? await resolveActiveCity(explicitCity) : await getActiveCity();
  const ivoryContext = city.slug === "danang" && (await cookies()).get(IVORY_ORDER_COOKIE)?.value === "1";
  const ivoryService = ivoryContext ? await getIvoryServiceHours().catch(()=>null) : null;
  const [deliveryConfig, zones, customer, seller] = await Promise.all([
    getDeliveryConfig(city.slug),
    listActiveDeliveryZones(city.slug),
    getCurrentCustomer().catch(() => null),
    import("@/lib/sellers").then((mod) => mod.sellerForCity(city.slug)),
  ]);
  const { sellerIsReady, snapshotSeller } = await import(
    "@/lib/sellers"
  );
  const sellerReady = sellerIsReady(seller);
  const { listPaymentMethodsForDisplay } = await import("@/lib/payments/catalog");
  const paymentReady = (await listPaymentMethodsForDisplay({ citySlug: city.slug })).some(
    (method) => method.selectable && method.id === "vietqr",
  );
  const { savedBillingForCustomer } = await import("@/lib/invoices/saved-billing");
  const savedBilling = customer
    ? await savedBillingForCustomer(customer.id).catch(() => [])
    : [];
  const sellerView =
    seller && sellerReady
      ? snapshotSeller(seller, { id: "", citySlug: city.slug })
      : null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <p className="text-[11px] tracking-[0.28em] text-rose uppercase">
        {t.checkout.kicker}
      </p>
      <h1 className="serif mt-3 max-w-2xl text-5xl text-forest">{t.checkout.title}</h1>
      <p className="mt-5 max-w-xl text-sm leading-7 text-moss">
        {paymentReady ? t.checkout.intro : t.checkout.introNoPayment}
      </p>
      <div className="mt-12">
        <CheckoutForm
          key={city.slug}
          locale={locale}
          dictionary={t}
          citySlug={city.slug}
          sellerView={sellerView}
          deliveryConfig={deliveryConfig}
          zones={zones}
          deliveryV2
          ivoryService={ivoryService?.enabled ? ivoryService : undefined}
          paymentReady={paymentReady}
          signedIn={Boolean(customer)}
          savedBilling={savedBilling}
          defaults={{
            name: customer?.name || undefined,
            email: customer?.email || undefined,
            phone: formatCheckoutPhone(customer?.phone),
            address: customer?.address || undefined,
          }}
        />
      </div>
    </div>
  );
}
