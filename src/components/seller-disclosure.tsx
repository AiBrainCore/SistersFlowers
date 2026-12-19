import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import {
  LEGAL_SELLER,
  sellerAddress,
  sellerLegalName,
} from "@/lib/legal-seller";

/** Compact owner block required on the storefront (homepage footer counts). */
export function SellerDisclosure({
  locale,
  dictionary,
  className = "",
}: {
  locale: Locale;
  dictionary: Dictionary;
  className?: string;
}) {
  const t = dictionary.seller;
  const seller = LEGAL_SELLER;
  const reg = seller.registration;

  const useEn = locale === "en";

  return (
    <div data-nosnippet className={className}>
      <p className="text-[11px] tracking-[0.16em] text-forest/80 uppercase">
        {t.kicker}
      </p>

      <div className="mt-3 grid gap-8 sm:grid-cols-2 sm:gap-10 lg:gap-16">
        <div>
          <p className="text-sm font-medium text-forest">
            {sellerLegalName(locale)}
          </p>
          <p className="mt-1 text-sm text-moss">
            {t.tradeName}: {seller.tradeName}
          </p>
          <dl className="mt-3 space-y-1.5 text-sm leading-6 text-forest/80">
            <div>
              <dt className="inline text-moss">{t.taxCode}: </dt>
              <dd className="inline font-medium tracking-wide text-forest">
                {seller.taxCode}
              </dd>
            </div>
            {reg?.number ? (
              <div>
                <dt className="inline text-moss">{t.regNumber}: </dt>
                <dd className="inline">
                  {reg.number}
                  {reg.issuedOn ? ` · ${t.issuedOn} ${reg.issuedOn}` : ""}
                  {reg.issuedByEn || reg.issuedByVi
                    ? ` · ${useEn ? reg.issuedByEn : reg.issuedByVi}`
                    : ""}
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="inline text-moss">{t.address}: </dt>
              <dd className="inline">{sellerAddress(locale)}</dd>
            </div>
            <div>
              <dt className="inline text-moss">{t.phone}: </dt>
              <dd className="inline">
                <a
                  href={`tel:${seller.phoneDisplay.replace(/\s/g, "")}`}
                  className="underline decoration-citrus/30 underline-offset-2 transition hover:text-citrus"
                >
                  {seller.phoneDisplay}
                </a>
              </dd>
            </div>
            {seller.email ? (
              <div>
                <dt className="inline text-moss">{t.email}: </dt>
                <dd className="inline">
                  <a
                    href={`mailto:${seller.email}`}
                    className="underline decoration-citrus/30 underline-offset-2 transition hover:text-citrus"
                  >
                    {seller.email}
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div className="sm:border-l sm:border-forest/10 sm:pl-10">
          <p className="text-xs leading-6 text-moss">{t.studiosNote}</p>
          <ul className="mt-2 space-y-2 text-sm leading-6 text-forest/80">
            {seller.studios.map((studio) => (
              <li key={studio.slug}>
                <span className="font-medium text-forest">
                  {useEn ? studio.nameEn : studio.nameVi}
                </span>
                <span className="mt-0.5 block text-xs text-forest/75 sm:text-sm">
                  {useEn ? studio.addressEn : studio.addressVi}
                </span>
              </li>
            ))}
          </ul>
          {seller.moitBadge?.href && seller.moitBadge.imageSrc ? (
            <a
              href={seller.moitBadge.href}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-block"
            >
              {/* MOIT badge is hosted on online.gov.vn — plain img avoids remote Image config. */}
              <img
                src={seller.moitBadge.imageSrc}
                alt={
                  useEn ? seller.moitBadge.altEn : seller.moitBadge.altVi
                }
                width={150}
                height={50}
                className="h-12 w-auto"
              />
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
