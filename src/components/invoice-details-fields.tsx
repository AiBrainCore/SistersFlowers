"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  emptyBilling,
  parseBilling,
  type BillingDetails,
  type BillingError,
} from "@/lib/invoices/billing";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";

export type BillingCopy = AdminDictionary["billing"];

const COUNTRIES =
  "VN AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS YE ZA ZM ZW"
    .split(" ")
    .filter((c, i, a) => a.indexOf(c) === i);

const inputClass =
  "mt-1 box-border min-h-11 w-full min-w-0 rounded-xl border border-black/15 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#C24712] focus:ring-2 focus:ring-[#C24712]/20";
const secondary =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-black/15 bg-white px-3 py-2 text-left text-sm font-medium text-neutral-800 hover:border-[#C24712] focus-visible:outline-2 focus-visible:outline-[#C24712]";

export function InvoiceDetailsFields({
  copy,
  locale,
  initial,
  saved = [],
  staff = false,
  mode = "create",
  deliveryAddress,
  canCopyAddress = true,
  compactCopy,
}: {
  compactCopy?: AdminDictionary["orders"]["compact"];
  copy: BillingCopy;
  locale: string;
  initial?: BillingDetails;
  saved?: Array<{ id: string; billing: BillingDetails }>;
  staff?: boolean;
  mode?: "create" | "edit";
  deliveryAddress?: string;
  canCopyAddress?: boolean;
}) {
  const [value, setValue] = useState<BillingDetails>(initial || emptyBilling());
  const [open, setOpen] = useState(mode === "edit" || Boolean(initial && (initial.type !== "retail" || initial.sendEmail)));
  const [otherPayer, setOtherPayer] = useState(Boolean(initial?.payerName));
  const [showHelp, setShowHelp] = useState(false);
  const [errors, setErrors] = useState<BillingError[]>([]);
  const [notice, setNotice] = useState("");
  const ref = useRef<HTMLDetailsElement>(null);

  // Country names and collation differ between server and browser ICU versions.
  const [localizedCountries, setLocalizedCountries] = useState<Array<{ code: string; name: string }> | null>(null);
  useEffect(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      names = null;
    }
    const list = COUNTRIES.map((code) => ({ code, name: names?.of(code) || code })).sort((a, b) =>
      a.code === "VN" ? -1 : b.code === "VN" ? 1 : a.name.localeCompare(b.name, locale),
    );
    queueMicrotask(() => setLocalizedCountries(list));
  }, [locale]);
  const countries = useMemo(
    () => localizedCountries || [{ code: value.country, name: value.country }],
    [localizedCountries, value.country],
  );

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const onSubmit = (event: SubmitEvent) => {
      const parsed = parseBilling(value);
      if (!parsed.ok) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setErrors(parsed.errors);
        setOpen(true);
      } else {
        setErrors([]);
      }
    };
    form.addEventListener("submit", onSubmit, true);
    return () => form.removeEventListener("submit", onSubmit, true);
  }, [value]);

  function set<K extends keyof BillingDetails>(key: K, next: BillingDetails[K]) {
    setValue((prev) => ({ ...prev, [key]: next }));
    setNotice("");
  }

  function formValue(name: string) {
    const form = ref.current?.closest("form");
    if (!form) return "";
    const data = new FormData(form).get(name);
    return typeof data === "string" ? data.trim() : "";
  }

  function useAddress() {
    const address = deliveryAddress?.trim() || formValue("address");
    if (!address || address === "Pickup at studio" || address === "—") {
      setNotice(copy.noAddress);
      return;
    }
    set("address", address);
  }

  function useEmail() {
    const email = formValue("email");
    if (!email) {
      setNotice(copy.noEmail);
      return;
    }
    set("email", email);
  }

  const field = (
    key: "name" | "taxId" | "address" | "email" | "contactName" | "payerName",
    label: string,
    required = false,
    type = "text",
  ) => (
    <label className="block min-w-0 text-sm">
      <span className="font-medium">
        {label}
        {required ? " *" : ""}
      </span>
      <input
        type={type}
        value={value[key]}
        onChange={(e) => set(key, e.target.value)}
        aria-required={required}
        maxLength={key === "address" ? 500 : key === "taxId" ? 64 : 250}
        autoComplete="off"
        className={inputClass}
      />
    </label>
  );

  return (
    <details
      ref={ref}
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={compactCopy ? "relative min-w-0" : "min-w-0 rounded-2xl border border-black/15 bg-white/70"}
      data-testid="invoice-details"
    >
      <summary onClick={compactCopy ? (e) => e.preventDefault() : undefined} className={compactCopy ? "flex min-h-8 cursor-default list-none flex-wrap items-center justify-between gap-2 text-sm font-semibold" : "flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-medium"}>
        <span>{compactCopy ? compactCopy.invoiceDetails : copy.title}</span>
        {!compactCopy ? (
          <span className="font-normal text-[#5C574F]">
            {copy[value.type]}
            {value.type === "business" && value.name ? ` · ${value.name}` : ""}
          </span>
        ) : null}
      </summary>
      {compactCopy ? (
        <button
          type="button"
          aria-label={compactCopy.help}
          title={compactCopy.help}
          aria-expanded={showHelp}
          onClick={() => setShowHelp((v) => !v)}
          className="absolute right-0 top-0 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#5C574F] focus-visible:outline-2 focus-visible:outline-[#C24712]"
        >
          <span aria-hidden="true" className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-black/30 text-xs">i</span>
        </button>
      ) : null}
      <div className={compactCopy ? "grid gap-3 pt-2" : "grid gap-4 border-t border-black/10 p-4"}>
        {compactCopy && showHelp ? (
          <div className="text-xs leading-5 text-[#5C574F]">
            <p className="m-0">{copy.hint}</p>
            <p className="m-0 mt-1">{copy.emailHint}</p>
          </div>
        ) : null}
        <input type="hidden" name="billingDetails" value={JSON.stringify(value)} />
        {!compactCopy ? <p className="m-0 text-sm leading-6 text-[#5C574F]">{copy.hint}</p> : null}

        {saved.length ? (
          <label className="block min-w-0 text-sm">
            <span className="font-medium">{copy.saved}</span>
            <select
              className={inputClass}
              defaultValue=""
              onChange={(e) => {
                const found = saved.find((s) => s.id === e.target.value);
                if (found) {
                  setValue({ ...found.billing, revision: value.revision });
                  setOtherPayer(Boolean(found.billing.payerName));
                  setErrors([]);
                }
              }}
            >
              <option value="">{copy.chooseSaved}</option>
              {saved.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.billing.name}
                  {s.billing.taxId ? ` · ${s.billing.taxId}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <fieldset className={compactCopy ? "m-0 grid w-full min-w-0 max-w-md grid-cols-3 gap-1 rounded-lg border border-black/15 bg-white p-1" : "m-0 grid min-w-0 grid-cols-1 gap-2 border-0 p-0 sm:grid-cols-3"}>
          <legend className="sr-only">{copy.title}</legend>
          {(["retail", "individual", "business"] as const).map((type) => (
            <label
              key={type}
              className={compactCopy
                ? `flex min-h-10 cursor-pointer items-center justify-center rounded-md px-2 py-1 text-center text-sm focus-within:outline-2 focus-within:outline-[#C24712] ${
                    value.type === type ? "bg-[#FFF4EB] font-semibold text-[#A83D0E]" : "bg-white text-[#5C574F]"
                  }`
                : `flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                    value.type === type
                      ? "border-[#C24712] bg-[#FFF4EB] font-medium"
                      : "border-black/15 bg-white"
                  }`}
            >
              <input
                type="radio"
                name={`billingType-${mode}`}
                checked={value.type === type}
                onChange={() => {
                  set("type", type);
                  setErrors([]);
                }}
                className={compactCopy ? "sr-only" : "h-4 w-4 shrink-0 accent-[#C24712]"}
              />
              <span>{compactCopy ? compactCopy[type === "business" ? "company" : type] : copy[type]}</span>
            </label>
          ))}
        </fieldset>

        {value.type !== "retail" ? (
          <div className={`grid min-w-0 grid-cols-1 sm:grid-cols-2 ${compactCopy ? "gap-3" : "gap-4"}`}>
            <div className="min-w-0">
              {field("name", value.type === "business" ? copy.companyName : copy.name, true)}
              {value.type === "individual" && mode === "create" ? (
                <button
                  type="button"
                  className={`${secondary} mt-2`}
                  onClick={() => {
                    const name = formValue("customerName");
                    if (name) set("name", name);
                  }}
                >
                  {copy.useName}
                </button>
              ) : null}
            </div>
            <label className="block min-w-0 text-sm">
              <span className="font-medium">{copy.country}</span>
              <select
                value={value.country}
                onChange={(e) => set("country", e.target.value)}
                className={inputClass}
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {value.type === "business"
              ? field("taxId", value.country === "VN" ? copy.taxId : copy.foreignId, true)
              : null}
            {compactCopy && value.type === "business" ? field("contactName", copy.contactName) : null}
            <div className={`min-w-0 ${compactCopy && value.type === "individual" ? "" : "sm:col-span-2"}`}>
              {field("address", value.type === "business" ? copy.address : copy.addressOptional, value.type === "business")}
              {mode === "create" && canCopyAddress ? (
                <button type="button" className={`${secondary} mt-2`} onClick={useAddress}>
                  {copy.useAddress}
                </button>
              ) : null}
            </div>
            {value.type === "business" && !compactCopy ? field("contactName", copy.contactName) : null}
            {value.type === "individual" ? field("taxId", copy.personalId) : null}
          </div>
        ) : null}

        {staff && !compactCopy ? field("payerName", copy.payerName) : null}
        {staff && compactCopy ? (
          <div className="grid content-start gap-2" data-compact-option="payer">
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={otherPayer}
                onChange={(e) => {
                  setOtherPayer(e.target.checked);
                  if (!e.target.checked) set("payerName", "");
                }}
                className="h-4 w-4 shrink-0 accent-[#C24712]"
              />
              {compactCopy.otherPayer}
            </label>
            {otherPayer ? field("payerName", compactCopy.payer) : null}
          </div>
        ) : null}

        <div className={compactCopy ? "grid content-start gap-2" : "grid gap-2"} data-compact-option={compactCopy ? "email" : undefined}>
          <label className={compactCopy ? "flex min-h-10 cursor-pointer items-center gap-2 text-sm" : "flex min-h-11 items-center gap-2 text-sm"}>
            <input
              type="checkbox"
              checked={value.sendEmail}
              onChange={(e) => {
                const checked = e.target.checked;
                const orderEmail = mode === "create" ? formValue("email") : "";
                setValue((prev) => ({
                  ...prev,
                  sendEmail: checked,
                  email: checked && !prev.email ? orderEmail : prev.email,
                }));
              }}
              className="h-4 w-4 shrink-0 accent-[#C24712]"
            />
            {compactCopy ? compactCopy.sendEmail : copy.sendEmail}
          </label>
          {value.sendEmail ? (
            <div>
              {field("email", copy.email, true, "email")}
              {mode === "create" ? (
                <button type="button" className={`${secondary} mt-2`} onClick={useEmail}>
                  {copy.useEmail}
                </button>
              ) : null}
            </div>
          ) : null}
          {!compactCopy ? <p className="m-0 text-xs leading-5 text-[#5C574F]">{copy.emailHint}</p> : null}
        </div>

        {notice ? (
          <p role="status" className="m-0 text-sm text-[#C24712]">
            {notice}
          </p>
        ) : null}
        {errors.length ? (
          <ul role="alert" className="m-0 list-disc pl-5 text-sm text-red-700">
            {errors.map((e) => (
              <li key={e}>{copy.errors[e]}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}
