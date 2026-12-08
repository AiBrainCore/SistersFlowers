import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { WorkshopRegisterForm } from "@/components/workshop-register-form";
import { WorkshopStudioContacts } from "@/components/workshop-studio-contacts";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { buildPageMetadata, siteUrl, workshopEventJsonLd } from "@/lib/seo";
import {
  assertPublicWorkshop,
  getWorkshopBySlug,
  markChronologicallyPastWorkshops,
  sessionAvailability,
} from "@/lib/workshops/db";
import {
  cityLabel,
  formatVnd,
  formatWorkshopDate,
  timeLabel,
  workshopAbsoluteUrl,
} from "@/lib/workshops/format";
import {
  isWorkshopChronologicallyPast,
  pickLocalized,
} from "@/lib/workshops/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/workshops/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const found = await getWorkshopBySlug(slug);
  if (!found) return {};
  // Draft QR landing still needs real SEO once content is ready.
  if (
    !assertPublicWorkshop(found.workshop.status) &&
    found.workshop.status !== "draft" &&
    found.workshop.status !== "hidden"
  ) {
    return {};
  }
  const w = found.workshop;
  const title = pickLocalized(w.title, locale);
  const description = pickLocalized(w.excerpt, locale).slice(0, 160);
  const meta = buildPageMetadata({
    locale: locale as Locale,
    title,
    description,
    pathWithoutLocale: `/workshops/${w.slug}`,
  });
  if (w.coverImage) {
    meta.openGraph = {
      ...meta.openGraph,
      images: [
        {
          url: w.coverImage.startsWith("http")
            ? w.coverImage
            : siteUrl(w.coverImage),
          alt: pickLocalized(w.coverAlt, locale) || title,
        },
      ],
    };
  }
  return meta;
}

export default async function WorkshopDetailPage({
  params,
}: PageProps<"/[locale]/workshops/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();

  await markChronologicallyPastWorkshops();

  const found = await getWorkshopBySlug(slug);
  if (!found) notFound();

  const { workshop: w, redirectedFrom } = found;
  if (redirectedFrom && w.slug !== slug) {
    redirect(`/${locale}/workshops/${w.slug}`);
  }

  // Public only — drafts 404 on storefront (admin uses Preview while logged... still 404 unless open)
  // Allow draft preview via ?preview=1 is out of scope; keep draft private.
  if (!assertPublicWorkshop(w.status) && w.status !== "draft") {
    notFound();
  }
  // For QR testing before publish: draft still resolves so printed URL works once published;
  // while draft, show a soft "coming soon" only if someone hits the exact QR early.
  const isDraft = w.status === "draft" || w.status === "hidden";
  const chronologicallyPast = isWorkshopChronologicallyPast(w.sessions);

  const { dictionary: t } = await getStorefrontDictionary(locale);
  const accent = w.accentColor || "#C24712";
  const title = pickLocalized(w.title, locale);
  const banners = w.media.filter((m: { kind: string }) => m.kind === "image");
  const afterPhotos = w.media.filter((m: { kind: string }) => m.kind === "after");
  const booklets = w.media.filter((m: { kind: string }) => m.kind === "booklet");
  const certificateMedia = w.media.filter(
    (m: { kind: string }) => m.kind === "certificate",
  );
  const certificatePreview = certificateMedia.find((m: { url: string }) =>
    /\.(jpe?g|png|webp)$/i.test(m.url),
  );
  const certificatePdf = certificateMedia.find((m: { url: string }) =>
    /\.pdf$/i.test(m.url),
  );
  const canRegister = w.status === "open" && !chronologicallyPast;

  const sessionOpts: Array<{
    id: string;
    label: string;
    dateLabel: string;
    timeLabel: string;
    remaining: number;
    capacity: number;
  }> = [];
  for (const s of w.sessions) {
    const avail = await sessionAvailability(s.id);
    sessionOpts.push({
      id: s.id,
      label:
        pickLocalized(s.label, locale) ||
        formatWorkshopDate(s.sessionDate, locale as Locale),
      dateLabel: formatWorkshopDate(s.sessionDate, locale as Locale),
      timeLabel: timeLabel(s.startTime, locale as Locale, {
        timeTbd: t.workshops.timeTbd,
      }),
      remaining: avail?.remaining ?? s.capacity,
      capacity: s.capacity,
    });
  }

  const packageOpts = w.packages
    .filter((p: { active: boolean }) => p.active)
    .map(
      (p: {
        id: string;
        slug: string;
        name: unknown;
        description: unknown;
        extrasNote?: unknown;
        priceConfirmed: boolean;
        priceVnd: number | null;
        adultsDefault: number;
        childrenDefault: number;
        treesIncluded: number;
      }) => {
        const bookable = Boolean(
          p.priceConfirmed && p.priceVnd != null && p.priceVnd > 0,
        );
        return {
          id: p.id,
          slug: p.slug,
          name: pickLocalized(p.name, locale),
          description: pickLocalized(p.description, locale),
          extrasNote: pickLocalized(p.extrasNote, locale),
          priceLabel: bookable
            ? formatVnd(p.priceVnd!, locale as Locale)
            : t.workshops.pricePending,
          priceVnd: p.priceVnd || 0,
          adultsDefault: p.adultsDefault,
          childrenDefault: p.childrenDefault,
          treesIncluded: p.treesIncluded,
          bookable,
        };
      },
    );

  const extrasLines = packageOpts
    .map((p: (typeof packageOpts)[number]) => p.extrasNote)
    .filter(Boolean);

  const primarySession = w.sessions[0];
  const eventJsonLd = primarySession
    ? workshopEventJsonLd({
        locale: locale as Locale,
        name: title,
        description: pickLocalized(w.excerpt, locale) || title,
        url: workshopAbsoluteUrl(locale as Locale, w.slug),
        image: w.coverImage,
        startDate: `${primarySession.sessionDate.toISOString().slice(0, 10)}T${
          primarySession.startTime?.trim() || "14:00"
        }:00+07:00`,
        status:
          chronologicallyPast && w.status === "open" ? "past" : w.status,
        venueName: w.venueName || "Sisters Flowers",
        venueAddress: w.venueAddress || "",
        citySlug: w.citySlug || "danang",
        priceVnd: packageOpts.find((p) => p.bookable)?.priceVnd ?? null,
      })
    : null;

  return (
    <div>
      {eventJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(eventJsonLd) }}
        />
      ) : null}
      <div
        className="border-b border-forest/5"
        style={{
          background: `linear-gradient(165deg, ${accent}18 0%, #fff8f2 45%, #f3ebe0 100%)`,
        }}
      >
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-8 lg:grid-cols-2 lg:items-start lg:px-8">
          <div className="relative mx-auto aspect-[7/10] w-full max-w-lg overflow-hidden rounded-[1.5rem] bg-[#f7efe6] lg:max-w-none">
            {w.coverImage ? (
              <Image
                src={w.coverImage}
                alt={pickLocalized(w.coverAlt, locale) || title}
                fill
                priority
                className="object-contain object-center"
                sizes="(max-width:1024px) 100vw, 50vw"
              />
            ) : null}
          </div>

          <div className="glass flex flex-col rounded-[1.5rem] p-5 sm:p-6">
            <p className="text-[11px] tracking-[0.24em] uppercase" style={{ color: accent }}>
              {t.workshops.kicker}
            </p>
            <h1 className="serif mt-2 text-3xl text-forest sm:text-4xl">{title}</h1>
            <p className="mt-3 text-sm leading-6 text-moss">
              {pickLocalized(w.excerpt, locale)}
            </p>
            {isDraft ? (
              <p className="mt-4 rounded-xl border border-forest/15 bg-white/80 px-3 py-2 text-sm text-moss">
                Draft — not open for public registration yet.
              </p>
            ) : null}

            <dl className="mt-5 space-y-2 text-sm text-moss">
              <div>
                <dt className="text-[11px] tracking-[0.12em] uppercase opacity-70">
                  {t.workshops.organizer}
                </dt>
                <dd className="text-forest">{w.organizerName}</dd>
              </div>
              {w.partners.length ? (
                <div>
                  <dt className="text-[11px] tracking-[0.12em] uppercase opacity-70">
                    {t.workshops.partner}
                  </dt>
                  <dd className="flex flex-wrap items-center gap-3 text-forest">
                    {w.partners.map(
                      (p: {
                        id: string;
                        name: string;
                        url: string;
                        logoUrl: string;
                      }) => (
                      <span key={p.id} className="inline-flex items-center gap-2">
                        {p.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.logoUrl}
                            alt={p.name}
                            className="h-8 w-auto object-contain"
                          />
                        ) : null}
                        {p.url ? (
                          <a href={p.url} className="underline decoration-citrus/40" target="_blank" rel="noreferrer">
                            {p.name}
                          </a>
                        ) : (
                          p.name
                        )}
                      </span>
                    ))}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-[11px] tracking-[0.12em] uppercase opacity-70">
                  {t.workshops.where}
                </dt>
                <dd className="text-forest">
                  {cityLabel(w.citySlug, locale as Locale)}
                  {w.venueName ? ` · ${w.venueName}` : ""}
                  <div className="mt-1 text-moss">
                    {w.venueAddressConfirmed && w.venueAddress
                      ? w.venueAddress
                      : t.workshops.addressPending}
                  </div>
                  {w.mapsUrl ? (
                    <a
                      href={w.mapsUrl}
                      className="mt-1 inline-flex text-citrus underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t.workshops.maps}
                    </a>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] tracking-[0.12em] uppercase opacity-70">
                  {t.workshops.when}
                </dt>
                <dd className="space-y-1 text-forest">
                  {w.sessions.map(
                    (s: {
                      id: string;
                      sessionDate: Date;
                      startTime: string | null;
                    }) => (
                    <div key={s.id}>
                      {formatWorkshopDate(s.sessionDate, locale as Locale)} ·{" "}
                      {timeLabel(s.startTime, locale as Locale, {
                        timeTbd: t.workshops.timeTbd,
                      })}
                      –17:00
                    </div>
                  ))}
                </dd>
              </div>
            </dl>

            <div className="mt-6">
              <WorkshopRegisterForm
                workshopId={w.id}
                locale={locale as Locale}
                sessions={sessionOpts}
                packages={packageOpts}
                canRegister={canRegister}
                labels={{
                  register: t.workshops.register,
                  registrationClosed: t.workshops.registrationClosed,
                  soldOut: t.workshops.soldOut,
                  session: t.workshops.session,
                  package: t.workshops.package,
                  adults: t.workshops.adults,
                  children: t.workshops.children,
                  trees: t.workshops.trees,
                  name: t.workshops.name,
                  phone: t.workshops.phone,
                  email: t.workshops.email,
                  drink: t.workshops.drink,
                  allergies: t.workshops.allergies,
                  photoConsent: t.workshops.photoConsent,
                  holdNote: t.workshops.holdNote,
                  submit: t.workshops.submit,
                  successTitle: t.workshops.successTitle,
                  successBody: t.workshops.successBody,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
        {banners.length ? (
          <section>
            <h2 className="text-lg font-medium text-forest">
              {t.workshops.banners}
            </h2>
            <p className="mt-1 text-sm text-moss">{t.workshops.bannersHint}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {banners.map(
                (b: { id: string; url: string; alt: unknown }, i: number) => {
                  const pdf = booklets[i];
                  return (
                    <figure key={b.id} className="overflow-hidden rounded-2xl border border-forest/10 bg-white shadow-[0_10px_28px_rgba(44,41,38,0.06)]">
                      <div className="relative aspect-[7/10] w-full bg-[#f7efe6]">
                        <Image
                          src={b.url}
                          alt={pickLocalized(b.alt, locale) || title}
                          fill
                          className="object-contain object-center"
                          sizes="(max-width:640px) 100vw, 40vw"
                        />
                      </div>
                      {pdf ? (
                        <figcaption className="border-t border-forest/5 px-3 py-2 text-center">
                          <a
                            href={pdf.url}
                            className="text-[11px] tracking-[0.12em] text-citrus uppercase"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {t.workshops.downloadPdf}
                          </a>
                        </figcaption>
                      ) : null}
                    </figure>
                  );
                },
              )}
            </div>
          </section>
        ) : null}

        {pickLocalized(w.description, locale) ? (
          <section>
            <h2 className="serif text-2xl text-forest">{title}</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.description, locale)}
            </p>
          </section>
        ) : null}

        {pickLocalized(w.terms, locale) ? (
          <section>
            <h2 className="text-lg font-medium text-forest">{t.workshops.howTo}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.terms, locale)}
            </p>
          </section>
        ) : null}

        <section>
          <h2 className="text-lg font-medium text-forest">{t.workshops.packages}</h2>
          <ul className="mt-3 space-y-3">
            {packageOpts.map((p: (typeof packageOpts)[number]) => (
              <li
                key={p.id}
                className="rounded-2xl border border-forest/10 bg-white/70 px-4 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="text-forest">{p.name}</strong>
                  <span className="text-sm font-semibold text-citrus">
                    {p.priceLabel}
                  </span>
                </div>
                {p.description ? (
                  <p className="mt-1 text-sm text-moss">{p.description}</p>
                ) : null}
              </li>
            ))}
          </ul>
          {extrasLines.length ? (
            <div className="mt-4 rounded-2xl border border-citrus/20 bg-citrus/5 px-4 py-3">
              <p className="text-[11px] tracking-[0.14em] text-citrus uppercase">
                {t.workshops.extras}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm leading-6 text-moss">
                {extrasLines[0]}
              </p>
            </div>
          ) : null}
        </section>

        {pickLocalized(w.whatYouGet, locale) ? (
          <section>
            <h2 className="text-lg font-medium text-forest">
              {t.workshops.whatYouGet}
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.whatYouGet, locale)}
            </p>
          </section>
        ) : null}

        {pickLocalized(w.program, locale) ? (
          <section>
            <h2 className="text-lg font-medium text-forest">{t.workshops.program}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.program, locale)}
            </p>
          </section>
        ) : null}

        {w.certificateEnabled &&
        (pickLocalized(w.certificateName, locale) || certificatePreview) ? (
          <section>
            <h2 className="text-lg font-medium text-forest">
              {t.workshops.certificate}
            </h2>
            {pickLocalized(w.certificateName, locale) ? (
              <p className="mt-1 font-medium text-forest">
                {pickLocalized(w.certificateName, locale)}
              </p>
            ) : null}
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.certificateDesc, locale) ||
                t.workshops.certificateHint}
            </p>
            {certificatePreview ? (
              <figure className="mt-4 overflow-hidden rounded-2xl border border-forest/10 bg-white shadow-[0_10px_28px_rgba(44,41,38,0.06)]">
                <div className="relative aspect-[297/210] w-full bg-[#f7efe6]">
                  <Image
                    src={certificatePreview.url}
                    alt={
                      pickLocalized(certificatePreview.alt, locale) ||
                      pickLocalized(w.certificateName, locale) ||
                      t.workshops.certificate
                    }
                    fill
                    className="object-contain object-center"
                    sizes="(max-width:640px) 100vw, 640px"
                  />
                </div>
                {certificatePdf ? (
                  <figcaption className="border-t border-forest/5 px-3 py-2 text-center">
                    <a
                      href={certificatePdf.url}
                      className="text-[11px] tracking-[0.12em] text-citrus uppercase"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t.workshops.downloadPdf}
                    </a>
                  </figcaption>
                ) : null}
              </figure>
            ) : null}
          </section>
        ) : null}

        <section>
          <h2 className="text-lg font-medium text-forest">
            {t.workshops.gallery}
          </h2>
          {afterPhotos.length ? (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {afterPhotos.map(
                (g: { id: string; url: string; alt: unknown }) => (
                <div
                  key={g.id}
                  className="relative aspect-square overflow-hidden rounded-xl bg-cream"
                >
                  <Image
                    src={g.url}
                    alt={pickLocalized(g.alt, locale) || title}
                    fill
                    className="object-cover"
                    sizes="33vw"
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 rounded-2xl border border-dashed border-forest/15 bg-cream/50 px-4 py-6 text-center text-sm text-moss">
              {t.workshops.photosSoon}
            </p>
          )}
        </section>
        {pickLocalized(w.cancelPolicy, locale) ? (
          <section>
            <h2 className="text-lg font-medium text-forest">
              {t.workshops.cancelPolicy}
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.cancelPolicy, locale)}
            </p>
            <WorkshopStudioContacts
              citySlug={w.citySlug || "danang"}
              labels={{
                hint: t.workshops.contactToChange,
                call: t.workshops.call,
                zalo: t.contact.zalo,
                messenger: t.contact.messenger,
                whatsapp: t.contact.whatsapp,
                facebook: t.contact.facebook,
                tiktok: t.contact.tiktok,
                instagram: t.workshops.instagram,
              }}
            />
          </section>
        ) : null}
        {pickLocalized(w.paymentNotes, locale) ? (
          <section>
            <h2 className="text-lg font-medium text-forest">
              {t.workshops.paymentNotes}
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.paymentNotes, locale)}
            </p>
          </section>
        ) : null}
        {pickLocalized(w.afterNotes, locale) ? (
          <section>
            <h2 className="text-lg font-medium text-forest">
              {t.workshops.afterNotes}
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-moss">
              {pickLocalized(w.afterNotes, locale)}
            </p>
            {/* Christmas × SALA — real Facebook pages to tag (not Instagram guesses). */}
            {w.slug === "christmas-in-bloom-2026" ? (
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <a
                    href="https://www.facebook.com/sistersflowers.danang"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-citrus hover:underline"
                  >
                    Facebook · Sisters Flowers Da Nang
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.facebook.com/sala.apartmentdn"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-citrus hover:underline"
                  >
                    Facebook · SALA Apartment
                  </a>
                </li>
              </ul>
            ) : null}
          </section>
        ) : null}

        <p>
          <Link
            href={`/${locale}/workshops`}
            className="text-[11px] tracking-[0.14em] text-citrus uppercase"
          >
            {t.workshops.backToList}
          </Link>
        </p>
      </div>
    </div>
  );
}
