"use client";

import Link from "next/link";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

type BuyerMode = "guest" | "account";

export function CheckoutBuyerMode({
  locale,
  dictionary,
  signedIn,
}: {
  locale: Locale;
  dictionary: Dictionary;
  signedIn: boolean;
}) {
  const t = dictionary.checkout;
  const [mode, setMode] = useState<BuyerMode>("guest");
  const next = encodeURIComponent(`/${locale}/checkout`);

  if (signedIn) {
    return (
      <p className="rounded-2xl border border-citrus/20 bg-cream/50 px-4 py-3 text-sm leading-6 text-forest">
        {t.buyerSignedIn}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="text-[11px] tracking-[0.16em] text-moss uppercase">
          {t.buyerModeTitle}
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(
            [
              ["guest", t.buyerGuest],
              ["account", t.buyerAccount],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`min-h-11 rounded-full border px-4 text-sm transition ${
                mode === id
                  ? "border-citrus bg-citrus text-white"
                  : "border-forest/15 bg-white text-forest"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      {mode === "account" ? (
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/${locale}/account/login?next=${next}`}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-forest/15 bg-white px-4 text-sm text-forest transition hover:border-citrus/40"
          >
            {t.buyerLogin}
          </Link>
          <Link
            href={`/${locale}/account/register?next=${next}`}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-citrus px-4 text-sm font-medium text-white transition hover:bg-citrus/90"
          >
            {t.buyerRegister}
          </Link>
        </div>
      ) : null}

      <p className="text-[13px] leading-5 text-moss">
        <span className="font-medium text-forest">{t.buyerBenefitsTitle}</span>{" "}
        {t.buyerBenefits}
      </p>
    </div>
  );
}
