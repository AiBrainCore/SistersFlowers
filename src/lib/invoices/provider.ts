import { createHmac, timingSafeEqual } from "node:crypto";
import type { BillingDetails } from "./billing";
import type { InvoiceLine } from "./tax";
import type { SellerSnapshot } from "@/lib/sellers";

/** Phase 1: no real provider is connected and official API issuance is disabled. */
export const OFFICIAL_INVOICE_API_ENABLED = false;

export type ProviderContext = {
  sellerId: string;
  provider: string;
  account: string;
  series: string;
  template: string;
  /** Server-side secret reference; the adapter resolves it without exposing the value. */
  credentialRef: string;
  certificateRef: string;
};

export type InvoicePayload = {
  idempotencyKey: string;
  mode: "official" | "test";
  kind: "original" | "adjustment" | "replacement";
  orderReference: string;
  seller: SellerSnapshot;
  buyer: BillingDetails;
  lines: InvoiceLine[];
  currency: string;
  total: number;
  taxTotal: number | null;
  handedOverAt: string;
  original?: {
    providerReference: string | null;
    invoiceNumber: string | null;
    invoiceSeries: string | null;
  };
  reason?: string;
};

export type ProviderResult =
  | {
      state: "issued";
      providerReference: string;
      invoiceNumber: string;
      invoiceSeries: string;
      invoiceTemplate: string;
      taxAuthorityCode: string | null;
      issuedAt: string;
    }
  | { state: "processing"; providerReference?: string }
  | { state: "rejected"; error: string }
  | { state: "not_found" };

export type ProviderDocuments = {
  pdf?: Uint8Array;
  xml?: string;
  pdfUrl?: string;
  xmlUrl?: string;
  viewUrl?: string;
};

export interface InvoiceProvider {
  readonly name: string;
  readonly mode: "official" | "test";
  validate(context: ProviderContext, invoice: InvoicePayload): Promise<string[]>;
  issue(context: ProviderContext, invoice: InvoicePayload, signal: AbortSignal): Promise<ProviderResult>;
  adjust(context: ProviderContext, invoice: InvoicePayload, signal: AbortSignal): Promise<ProviderResult>;
  replace(context: ProviderContext, invoice: InvoicePayload, signal: AbortSignal): Promise<ProviderResult>;
  /** Must support lookup by the original idempotency key after a lost response. */
  getStatus(
    context: ProviderContext,
    lookup: { idempotencyKey: string; providerReference?: string | null },
    signal: AbortSignal,
  ): Promise<ProviderResult>;
  getDocuments(
    context: ProviderContext,
    providerReference: string,
    signal: AbortSignal,
  ): Promise<ProviderDocuments>;
  getReferences(context: ProviderContext): Promise<{ series: string[]; templates: string[] }>;
}

export class ProviderTimeoutError extends Error {
  constructor() {
    super("provider_timeout");
  }
}

/** Definitive failure: the adapter guarantees the provider did not accept the request. */
export class ProviderRejectedError extends Error {}

export async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new ProviderTimeoutError());
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Generic signed-webhook verification for a future adapter. No public endpoint is exposed. */
export function verifyInvoiceWebhook(input: {
  rawBody: string;
  timestamp: string;
  signature: string;
  secret: string;
  now?: number;
  toleranceMs?: number;
}) {
  if (!input.secret || !/^\d+$/.test(input.timestamp)) return false;
  const now = input.now ?? Date.now();
  if (Math.abs(now - Number(input.timestamp)) > (input.toleranceMs ?? 5 * 60 * 1000)) {
    return false;
  }
  const expected = createHmac("sha256", input.secret)
    .update(`${input.timestamp}.${input.rawBody}`)
    .digest();
  if (!/^[a-f0-9]{64}$/i.test(input.signature)) return false;
  return timingSafeEqual(expected, Buffer.from(input.signature, "hex"));
}

/** Resolve only a seller-specific environment variable; never return it to the UI. */
export function isValidSecretReference(value: string) {
  return value === "" || /^SF_EINVOICE_[A-Z0-9_]+$/.test(value);
}

export function readProviderSecret(reference: string) {
  if (!reference || !isValidSecretReference(reference)) return null;
  return process.env[reference] || null;
}
