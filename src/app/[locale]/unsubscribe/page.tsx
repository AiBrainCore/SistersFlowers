import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { BRAND } from "@/lib/brand";
import {
  unsubscribeCopy,
  verifyUnsubscribeToken,
} from "@/lib/mail/unsubscribe";
import { buildPageMetadata } from "@/lib/seo";
import { confirmUnsubscribeAction } from "./actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/unsubscribe">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const copy = unsubscribeCopy[locale as Locale];
  return buildPageMetadata({
    locale: locale as Locale,
    title: copy.pageTitle,
    description: copy.pageBody,
    pathWithoutLocale: "/unsubscribe",
  });
}

export default async function UnsubscribePage({
  params,
  searchParams,
}: PageProps<"/[locale]/unsubscribe">) {
  const { locale: rawLocale } = await params;
  if (!isLocale(rawLocale)) notFound();
  const locale = rawLocale as Locale;
  const copy = unsubscribeCopy[locale];
  const query = await searchParams;
  const token = typeof query.token === "string" ? query.token : null;
  const email = verifyUnsubscribeToken(token);
  const confirmed = query.done === "1" && Boolean(email);

  async function confirm(formData: FormData) {
    "use server";
    const result = await confirmUnsubscribeAction(formData);
    const { redirect } = await import("next/navigation");
    if (!result.ok) {
      redirect(`/${locale}/unsubscribe`);
    }
    redirect(
      `/${locale}/unsubscribe?token=${encodeURIComponent(token || "")}&done=1`,
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-5 sm:py-20">
      <p className="text-[11px] tracking-[0.28em] text-citrus uppercase">
        {BRAND.name}
      </p>
      <h1 className="serif mt-3 text-4xl text-forest sm:text-5xl">
        {copy.pageTitle}
      </h1>
      <p className="mt-5 text-sm leading-7 text-moss">
        {!email
          ? copy.pageInvalid
          : confirmed
            ? copy.pageDone
            : copy.pageBody}
      </p>
      {email ? (
        <p className="mt-3 text-sm text-forest">{email}</p>
      ) : null}
      {email && !confirmed ? (
        <form action={confirm} className="mt-6">
          <input type="hidden" name="token" value={token || ""} />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-full bg-citrus px-5 font-medium text-white"
          >
            {copy.pageConfirm}
          </button>
        </form>
      ) : null}
      <div className="mt-8 flex flex-wrap gap-4 text-sm">
        <Link
          href={`/${locale}/shop`}
          className="inline-flex min-h-11 items-center rounded-full bg-citrus px-5 font-medium text-white"
        >
          {copy.pageCta}
        </Link>
        <Link
          href={`/${locale === "en" ? "vi" : "en"}/unsubscribe${token ? `?token=${encodeURIComponent(token)}` : ""}`}
          className="inline-flex min-h-11 items-center text-moss underline hover:text-citrus"
        >
          {locale === "en" ? "Tiếng Việt" : "English"}
        </Link>
      </div>
    </div>
  );
}
