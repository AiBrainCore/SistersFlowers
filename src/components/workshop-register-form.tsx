"use client";

import { useMemo, useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import { HOLD_MINUTES } from "@/lib/workshops/types";

type SessionOpt = {
  id: string;
  label: string;
  dateLabel: string;
  timeLabel: string;
  remaining: number;
  capacity: number;
};

type PackageOpt = {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceLabel: string;
  priceVnd: number;
  adultsDefault: number;
  childrenDefault: number;
  treesIncluded: number;
  bookable: boolean;
};

function QtyStepper({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  onChange: (next: number) => void;
}) {
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(value + 1);
  return (
    <label className="grid min-w-0 gap-0.5 text-[11px]">
      <span className="text-moss">{label}</span>
      <div className="flex min-h-10 items-stretch overflow-hidden rounded-lg border border-forest/15 bg-white">
        <button
          type="button"
          aria-label={`${label} −`}
          onClick={dec}
          disabled={value <= min}
          className="inline-flex min-w-10 shrink-0 items-center justify-center text-base text-forest transition hover:bg-cream disabled:opacity-35"
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={label}
          className="min-w-0 flex-1 border-x border-forest/10 bg-transparent text-center text-sm tabular-nums outline-none"
          value={String(value)}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            if (digits === "") {
              onChange(min);
              return;
            }
            onChange(Math.max(min, Number.parseInt(digits, 10) || min));
          }}
        />
        <button
          type="button"
          aria-label={`${label} +`}
          onClick={inc}
          className="inline-flex min-w-10 shrink-0 items-center justify-center text-base text-forest transition hover:bg-cream"
        >
          +
        </button>
      </div>
    </label>
  );
}

export function WorkshopRegisterForm({
  workshopId,
  locale,
  sessions,
  packages,
  labels,
  canRegister,
}: {
  workshopId: string;
  locale: Locale;
  sessions: SessionOpt[];
  packages: PackageOpt[];
  canRegister: boolean;
  labels: {
    register: string;
    registrationClosed: string;
    soldOut: string;
    session: string;
    package: string;
    adults: string;
    children: string;
    trees: string;
    name: string;
    phone: string;
    email: string;
    drink: string;
    allergies: string;
    photoConsent: string;
    holdNote: string;
    submit: string;
    successTitle: string;
    successBody: string;
  };
}) {
  const bookablePackages = packages.filter((p) => p.bookable);
  const [sessionId, setSessionId] = useState(sessions[0]?.id || "");
  const [packageId, setPackageId] = useState(bookablePackages[0]?.id || "");
  const selectedPkg = useMemo(
    () => bookablePackages.find((p) => p.id === packageId),
    [bookablePackages, packageId],
  );
  const [adults, setAdults] = useState(selectedPkg?.adultsDefault || 1);
  const [children, setChildren] = useState(selectedPkg?.childrenDefault || 0);
  const [trees, setTrees] = useState(selectedPkg?.treesIncluded || 1);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    reference: string;
    payUrl?: string | null;
  } | null>(null);

  const selectedSession = sessions.find((s) => s.id === sessionId);
  const seats = adults + children;

  if (!canRegister) {
    return (
      <p className="rounded-2xl border border-forest/10 bg-white/80 px-4 py-3 text-sm text-moss">
        {labels.registrationClosed}
      </p>
    );
  }

  if (result) {
    return (
      <div className="rounded-2xl border border-citrus/30 bg-citrus/5 p-4">
        <h3 className="font-medium text-forest">{labels.successTitle}</h3>
        <p className="mt-2 text-sm text-moss">
          {labels.successBody.replace("{ref}", result.reference)}
        </p>
        {result.payUrl ? (
          <a
            href={result.payUrl}
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-citrus px-5 text-[11px] tracking-[0.14em] text-ivory uppercase"
          >
            VietQR / Pay
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="space-y-2.5 rounded-2xl border border-forest/10 bg-white/90 p-3.5 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        startTransition(async () => {
          try {
            const res = await fetch("/api/workshops/register", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                workshopId,
                sessionId,
                packageId,
                locale,
                customerName: String(fd.get("name") || ""),
                phone: String(fd.get("phone") || ""),
                email: String(fd.get("email") || ""),
                adults,
                children,
                trees,
                drinkChoice: String(fd.get("drink") || ""),
                allergies: String(fd.get("allergies") || ""),
                photoConsent: fd.get("photoConsent") === "on",
              }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
              setError(data.error || "failed");
              return;
            }
            // Prefer the pay page (QR + bank details). Track has no VietQR image.
            const payPath =
              data.trackingToken
                ? `/${locale}/order/pay/${data.trackingToken}`
                : null;
            if (payPath && data.payment?.qrImageUrl) {
              window.location.assign(payPath);
              return;
            }
            if (data.paymentError) {
              setError(String(data.paymentError));
            }
            setResult({
              reference: data.reference,
              payUrl: payPath,
            });
          } catch {
            setError("network");
          }
        });
      }}
    >
      <h3 className="serif text-lg text-forest sm:text-xl">{labels.register}</h3>
      <p className="text-[11px] leading-4 text-moss/90">
        {labels.holdNote.replace("{minutes}", String(HOLD_MINUTES))}
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-0.5 text-xs">
          <span className="text-moss">{labels.session}</span>
          <select
            className="min-h-10 rounded-lg border border-forest/15 bg-white px-2.5 text-sm"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            required
          >
            {sessions.map((s) => {
              const almostFull = s.remaining > 0 && s.remaining <= 5;
              const label =
                almostFull
                  ? `${s.dateLabel} · ${s.timeLabel} · ${s.remaining} left`
                  : `${s.dateLabel} · ${s.timeLabel}`;
              return (
                <option key={s.id} value={s.id} disabled={s.remaining <= 0}>
                  {s.remaining <= 0 ? `${s.dateLabel} · ${labels.soldOut}` : label}
                </option>
              );
            })}
          </select>
        </label>

        <label className="grid gap-0.5 text-xs">
          <span className="text-moss">{labels.package}</span>
          <select
            className="min-h-10 rounded-lg border border-forest/15 bg-white px-2.5 text-sm"
            value={packageId}
            onChange={(e) => {
              const id = e.target.value;
              setPackageId(id);
              const pkg = bookablePackages.find((p) => p.id === id);
              if (pkg) {
                setAdults(Math.max(1, pkg.adultsDefault || 1));
                setChildren(pkg.childrenDefault || 0);
                setTrees(Math.max(1, pkg.treesIncluded || 1));
              }
            }}
            required
          >
            {bookablePackages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.priceLabel}
              </option>
            ))}
          </select>
        </label>
      </div>
      {selectedPkg?.description ? (
        <p className="-mt-1 text-[11px] text-moss">{selectedPkg.description}</p>
      ) : null}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <QtyStepper
          label={labels.adults}
          value={adults}
          min={1}
          onChange={setAdults}
        />
        <QtyStepper
          label={labels.children}
          value={children}
          min={0}
          onChange={setChildren}
        />
        <QtyStepper
          label={labels.trees}
          value={trees}
          min={1}
          onChange={setTrees}
        />
      </div>

      {selectedSession && seats > selectedSession.remaining ? (
        <p className="text-xs text-citrus">{labels.soldOut}</p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-0.5 text-xs sm:col-span-1">
          <span className="text-moss">{labels.name}</span>
          <input
            name="name"
            required
            className="min-h-10 rounded-lg border border-forest/15 px-2.5 text-sm"
          />
        </label>
        <label className="grid gap-0.5 text-xs">
          <span className="text-moss">{labels.phone}</span>
          <input
            name="phone"
            required
            className="min-h-10 rounded-lg border border-forest/15 px-2.5 text-sm"
          />
        </label>
      </div>

      <details className="rounded-lg border border-forest/10 bg-cream/40 px-2.5 py-2">
        <summary className="cursor-pointer text-[11px] tracking-[0.06em] text-moss uppercase">
          {labels.email.replace(/\(.*?\)/g, "").trim()} / {labels.drink.replace(/\(.*?\)/g, "").trim()}
        </summary>
        <div className="mt-2 grid gap-2">
          <label className="grid gap-0.5 text-xs">
            <span className="text-moss">{labels.email}</span>
            <input
              name="email"
              type="email"
              className="min-h-10 rounded-lg border border-forest/15 px-2.5 text-sm"
            />
          </label>
          <label className="grid gap-0.5 text-xs">
            <span className="text-moss">{labels.drink}</span>
            <input
              name="drink"
              className="min-h-10 rounded-lg border border-forest/15 px-2.5 text-sm"
            />
          </label>
          <label className="grid gap-0.5 text-xs">
            <span className="text-moss">{labels.allergies}</span>
            <textarea
              name="allergies"
              rows={2}
              className="rounded-lg border border-forest/15 px-2.5 py-1.5 text-sm"
            />
          </label>
        </div>
      </details>

      <label className="flex items-start gap-2 text-xs leading-4 text-moss">
        <input type="checkbox" name="photoConsent" className="mt-0.5" />
        <span>{labels.photoConsent}</span>
      </label>

      {error ? <p className="text-xs text-citrus">{error}</p> : null}

      <button
        type="submit"
        disabled={pending || !bookablePackages.length}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-citrus text-[11px] tracking-[0.14em] text-ivory uppercase disabled:opacity-60"
      >
        {labels.submit}
      </button>
    </form>
  );
}
