export const BILLING_TYPES = ["retail", "individual", "business"] as const;
export type BillingType = (typeof BILLING_TYPES)[number];

export type BillingDetails = {
  type: BillingType;
  name: string;
  taxId: string;
  address: string;
  country: string;
  email: string;
  contactName: string;
  /** Optional separate payer; never changes the billing party. */
  payerName: string;
  sendEmail: boolean;
  revision: number;
};

export type BillingError =
  | "type"
  | "name"
  | "taxId"
  | "address"
  | "country"
  | "email"
  | "length"
  | "retail_disabled";

export function emptyBilling(): BillingDetails {
  return {
    type: "retail",
    name: "",
    taxId: "",
    address: "",
    country: "VN",
    email: "",
    contactName: "",
    payerName: "",
    sendEmail: false,
    revision: 0,
  };
}

export type BillingResult =
  | { ok: true; value: BillingDetails }
  | { ok: false; errors: BillingError[] };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Vietnam: 10-digit enterprise code, 13-digit branch code, or 12-digit personal ID. */
export function isVietnamTaxCode(value: string) {
  return /^(?:\d{10}|\d{12}|\d{10}-?\d{3})$/.test(value);
}

export function parseBilling(input: unknown): BillingResult {
  if (input === undefined || input === null) return { ok: true, value: emptyBilling() };
  if (typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["type"] };
  }
  const raw = input as Record<string, unknown>;
  const errors = new Set<BillingError>();
  const type = raw.type;
  if (typeof type !== "string" || !(BILLING_TYPES as readonly string[]).includes(type)) {
    return { ok: false, errors: ["type"] };
  }
  const text = (key: string, max: number) => {
    const value = raw[key];
    if (value === undefined || value === null) return "";
    if (typeof value !== "string") {
      errors.add("length");
      return "";
    }
    const trimmed = value.trim();
    if (trimmed.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(trimmed)) {
      errors.add("length");
    }
    return trimmed;
  };

  const value = emptyBilling();
  value.type = type as BillingType;
  value.sendEmail = raw.sendEmail === true;
  value.email = text("email", 254).toLowerCase();
  value.payerName = text("payerName", 200);
  value.revision =
    typeof raw.revision === "number" && Number.isInteger(raw.revision) && raw.revision >= 0
      ? raw.revision
      : 0;

  if (value.type !== "retail") {
    value.name = text("name", 250);
    value.taxId = text("taxId", 64);
    value.address = text("address", 500);
    value.country = (text("country", 2) || "VN").toUpperCase();
    if (!value.name) errors.add("name");
    if (!/^[A-Z]{2}$/.test(value.country)) errors.add("country");

    if (value.type === "business") {
      value.contactName = text("contactName", 200);
      if (!value.address) errors.add("address");
      if (!value.taxId) errors.add("taxId");
      else if (value.country === "VN") {
        if (!isVietnamTaxCode(value.taxId)) errors.add("taxId");
      } else if (!/^[A-Za-z0-9][A-Za-z0-9 ./-]{0,63}$/.test(value.taxId)) {
        errors.add("taxId");
      }
    }
  }

  if (value.email && !EMAIL.test(value.email)) errors.add("email");
  if (value.sendEmail && !value.email) errors.add("email");

  return errors.size ? { ok: false, errors: [...errors] } : { ok: true, value };
}

/** Read a stored snapshot. Historical orders without one are retail consumers. */
export function readBilling(raw: unknown): BillingDetails {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyBilling();
  return { ...emptyBilling(), ...(raw as Partial<BillingDetails>) };
}

export function billingFromForm(form: FormData): BillingDetails | undefined {
  const raw = form.get("billingDetails");
  if (typeof raw !== "string" || !raw) return undefined;
  try {
    return JSON.parse(raw) as BillingDetails;
  } catch {
    // Force server-side validation to reject malformed input.
    return { ...emptyBilling(), type: "invalid" as BillingType };
  }
}

export function billingKey(value: BillingDetails) {
  return [
    value.type,
    value.country,
    value.taxId || value.name.toLowerCase(),
    value.name.toLowerCase(),
    value.address.toLowerCase(),
    value.email,
  ].join("|");
}
