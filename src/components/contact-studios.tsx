import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { StudioCard } from "@/components/studio-card";
import { cityDisplayName } from "@/lib/city-display";
import { DALAT_ORDER_SELLER, LEGAL_SELLER } from "@/lib/legal-seller";
import {
  STUDIO_CONTACTS,
  STUDIO_GBP_NAME,
  studioMapsUrl,
  type StudioContact,
} from "@/lib/studio-contacts";

function studioSeller(studio: StudioContact) {
  if (studio.slug === "dalat") {
    return {
      name: DALAT_ORDER_SELLER.legalNameVi,
      taxCode: DALAT_ORDER_SELLER.taxCode,
    };
  }
  return {
    name: LEGAL_SELLER.legalNameVi,
    taxCode: LEGAL_SELLER.taxCode,
  };
}

/** Both studios, always server-rendered. Independent of the city cookie. */
export function ContactStudios({
  locale,
  dictionary,
}: {
  locale: Locale;
  dictionary: Dictionary;
}) {
  const c = dictionary.contact;
  const footer = dictionary.footer;

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-8">
      {STUDIO_CONTACTS.map((studio) => {
        const city = cityDisplayName(
          {
            slug: studio.slug,
            nameEn: studio.nameEn,
            nameVi: studio.nameVi,
          },
          locale,
        );
        const heading = `Sisters Flowers ${city}`;
        const seller = studioSeller(studio);
        const mapsHref = studioMapsUrl(studio);
        const shopHref =
          studio.slug === "dalat"
            ? `/${locale}/shop?city=dalat`
            : `/${locale}/shop?city=danang`;
        const deliveryHref =
          studio.slug === "dalat"
            ? `/${locale}/delivery?city=dalat`
            : `/${locale}/delivery?city=danang`;
        const shopLabel =
          studio.slug === "dalat"
            ? footer.flowerShopDalat
            : footer.flowerShopDanang;
        const deliveryLabel =
          studio.slug === "dalat"
            ? footer.flowerDeliveryDalat
            : footer.flowerDeliveryDanang;

        return (
          <section
            key={studio.slug}
            id={studio.slug}
            aria-labelledby={`${studio.slug}-heading`}
            className="flex flex-col gap-4"
          >
            <div>
              <h2
                id={`${studio.slug}-heading`}
                className="serif text-2xl text-forest sm:text-3xl"
              >
                {heading}
              </h2>
              <p className="mt-2 text-sm leading-6 text-moss">
                {c.studioLead.replace("{studio}", city)}
              </p>
            </div>

            <StudioCard
              studio={studio}
              locale={locale}
              directionsLabel={footer.directions}
              callLabel={footer.call}
              emphasize
              showCallButton={false}
              socialLabels={{
                phones: c.phonesLabel,
                social: c.socialLabel,
                facebook: c.facebook,
                messenger: c.messenger,
                tiktok: c.tiktok,
                whatsapp: c.whatsapp,
                zalo: c.zalo,
              }}
            />

            <dl className="space-y-2 text-sm leading-6 text-forest">
              <div>
                <dt className="text-[11px] tracking-[0.16em] text-citrus uppercase">
                  {c.nameLabel}
                </dt>
                <dd>{STUDIO_GBP_NAME}</dd>
              </div>
              <div>
                <dt className="text-[11px] tracking-[0.16em] text-citrus uppercase">
                  {c.addressLabel}
                </dt>
                <dd>
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noreferrer"
                    className="underline-offset-2 hover:text-citrus hover:underline"
                  >
                    {studio.addressVi}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] tracking-[0.16em] text-citrus uppercase">
                  {c.phonesLabel}
                </dt>
                <dd className="tabular-nums">
                  {studio.phones.map((phone) => phone.display).join(" · ")}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] tracking-[0.16em] text-citrus uppercase">
                  {c.hoursLabel}
                </dt>
                <dd className="text-moss">
                  {c.hoursNote}{" "}
                  <a
                    href={mapsHref}
                    target="_blank"
                    rel="noreferrer"
                    className="text-forest underline-offset-2 hover:text-citrus hover:underline"
                  >
                    {footer.directions}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] tracking-[0.16em] text-citrus uppercase">
                  {c.sellerLabel}
                </dt>
                <dd>
                  {seller.name}
                  <span className="text-moss">
                    {" "}
                    · {dictionary.seller.taxCode} {seller.taxCode}
                  </span>
                </dd>
              </div>
            </dl>

            <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <Link
                href={shopHref}
                className="inline-flex min-h-11 items-center text-citrus underline-offset-2 hover:underline"
              >
                {shopLabel}
              </Link>
              <Link
                href={deliveryHref}
                className="inline-flex min-h-11 items-center text-citrus underline-offset-2 hover:underline"
              >
                {deliveryLabel}
              </Link>
            </p>
          </section>
        );
      })}
    </div>
  );
}
