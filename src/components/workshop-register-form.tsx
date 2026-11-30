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
      className="space-y-3 rounded-2xl border border-forest/10 bg-white/80 p-4"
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
            const payUrl =
              data.payment?.qrImageUrl ||
              (data.orderId
                ? `/${locale}/order/pay/${data.trackingToken || ""}`
                : null);
            setResult({
              reference: data.reference,
              payUrl:
                data.payment?.qrImageUrl
                  ? `/${locale}/order/track/${data.trackingToken}`
                  : payUrl,
            });
          } catch {
            setError("network");
          }
        });
      }}
    >
      <h3 className="serif text-xl text-forest">{labels.register}</h3>
      <p className="text-xs text-moss">
        {labels.holdNote.replace("{minutes}", String(HOLD_MINUTES))}
      </p>

      <label className="grid gap-1 text-sm">
        <span>{labels.session}</span>
        <select
          className="min-h-11 rounded-xl border border-forest/15 bg-white px-3"
          value={sessionId}
          onChange={(e) => setSessionId(e.target.value)}
          required
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id} disabled={s.remaining <= 0}>
              {s.dateLabel} · {s.timeLabel} · {s.remaining}/{s.capacity}
            </option>
          ))}
        </select>
      </label>

      <label className="grid gap-1 text-sm">
        <span>{labels.package}</span>
        <select
          className="min-h-11 rounded-xl border border-forest/15 bg-white px-3"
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
      {selectedPkg?.description ? (
        <p className="text-xs text-moss">{selectedPkg.description}</p>
      ) : null}

      <div className="grid grid-cols-3 gap-2">
        <label className="grid gap-1 text-sm">
          <span>{labels.adults}</span>
          <input
            type="number"
            min={1}
            className="min-h-11 rounded-xl border border-forest/15 px-3"
            value={adults}
            onChange={(e) => setAdults(Number(e.target.value) || 1)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>{labels.children}</span>
          <input
            type="number"
            min={0}
            className="min-h-11 rounded-xl border border-forest/15 px-3"
            value={children}
            onChange={(e) => setChildren(Number(e.target.value) || 0)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>{labels.trees}</span>
          <input
            type="number"
            min={1}
            className="min-h-11 rounded-xl border border-forest/15 px-3"
            value={trees}
            onChange={(e) => setTrees(Number(e.target.value) || 1)}
          />
        </label>
      </div>

      {selectedSession && seats > selectedSession.remaining ? (
        <p className="text-sm text-citrus">{labels.soldOut}</p>
      ) : null}

      <label className="grid gap-1 text-sm">
        <span>{labels.name}</span>
        <input
          name="name"
          required
          className="min-h-11 rounded-xl border border-forest/15 px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        <span>{labels.phone}</span>
        <input
          name="phone"
          required
          className="min-h-11 rounded-xl border border-forest/15 px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        <span>{labels.email}</span>
        <input
          name="email"
          type="email"
          className="min-h-11 rounded-xl border border-forest/15 px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        <span>{labels.drink}</span>
        <input
          name="drink"
          className="min-h-11 rounded-xl border border-forest/15 px-3"
        />
      </label>
      <label className="grid gap-1 text-sm">
        <span>{labels.allergies}</span>
        <textarea
          name="allergies"
          rows={2}
          className="rounded-xl border border-forest/15 px-3 py-2"
        />
      </label>
      <label className="flex items-start gap-2 text-sm text-moss">
        <input type="checkbox" name="photoConsent" className="mt-1" />
        <span>{labels.photoConsent}</span>
      </label>

      {error ? (
        <p className="text-sm text-citrus">{error}</p>
      ) : null}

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
