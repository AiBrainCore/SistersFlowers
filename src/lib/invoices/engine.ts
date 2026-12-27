import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { SellerSnapshot } from "@/lib/sellers";
import { parseBilling, readBilling, emptyBilling, type BillingDetails } from "./billing";
import { evaluateInvoice } from "./evaluation";
import { buildInvoiceLines, type InvoiceLine } from "./tax";
import { resolveCorrectionNames, resolveVietnameseItemNames } from "./item-names";
import { readExternalInvoiceXml, sameInvoiceNumber } from "./external-xml";
import {
  OFFICIAL_INVOICE_API_ENABLED,
  ProviderRejectedError,
  ProviderTimeoutError,
  withTimeout,
  type InvoicePayload,
  type InvoiceProvider,
  type ProviderContext,
  type ProviderResult,
} from "./provider";

export class InvoiceError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export type Actor = {
  id: string;
  email?: string | null;
  name?: string | null;
  role: string;
};

type Tx = Prisma.TransactionClient;

export function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function lockOrder(tx: Tx, orderId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE
  `;
  if (!rows.length) throw new InvoiceError("order_not_found");
}

export async function audit(
  tx: Tx,
  actor: Actor | null,
  orderId: string,
  action: string,
  summary: string,
  meta?: unknown,
) {
  await tx.staffAuditLog.create({
    data: {
      staffId: actor?.id || null,
      staffEmail: actor?.email || null,
      staffName: actor?.name || null,
      role: actor?.role || "system",
      action,
      entityType: "order",
      entityId: orderId,
      summary: summary.slice(0, 500),
      meta: meta === undefined ? undefined : json(meta),
    },
  });
}

export const invoiceSelect = {
  id: true,
  orderId: true,
  sellerId: true,
  mode: true,
  kind: true,
  status: true,
  idempotencyKey: true,
  originalId: true,
  reason: true,
  provider: true,
  providerAccount: true,
  providerReference: true,
  invoiceNumber: true,
  invoiceSeries: true,
  invoiceTemplate: true,
  taxAuthorityCode: true,
  currency: true,
  total: true,
  taxTotal: true,
  sellerSnapshot: true,
  buyerSnapshot: true,
  lines: true,
  taxSnapshot: true,
  handedOverAt: true,
  issuedAt: true,
  pdfUrl: true,
  xmlUrl: true,
  viewUrl: true,
  lastError: true,
  needsReview: true,
  reviewReason: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.InvoiceSelect;

export const invoiceOrderInclude = {
  items: true,
  financeEvents: { orderBy: { sequence: "asc" } },
  statusHistory: {
    where: { toStatus: { in: ["delivered", "completed"] } },
    orderBy: { createdAt: "desc" },
    take: 5,
  },
  invoices: { orderBy: { createdAt: "asc" }, select: invoiceSelect },
} satisfies Prisma.OrderInclude;

async function loadOrder(tx: Tx, orderId: string) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: invoiceOrderInclude,
  });
  if (!order) throw new InvoiceError("order_not_found");
  return order;
}

export async function updateBilling(input: {
  orderId: string;
  billing: unknown;
  actor: Actor;
  expectedRevision?: number;
}) {
  const parsed = parseBilling(input.billing);
  if (!parsed.ok) throw new InvoiceError(`billing_${parsed.errors[0]}`);
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, input.orderId);
    const order = await loadOrder(tx, input.orderId);
    if (order.invoices.some((i) => i.mode === "official")) {
      throw new InvoiceError("billing_locked");
    }
    const before = readBilling(order.billingDetails);
    if (
      input.expectedRevision !== undefined &&
      input.expectedRevision !== before.revision
    ) {
      throw new InvoiceError("billing_conflict");
    }
    if (order.sellerId && parsed.value.type === "retail") {
      const config = await tx.sellerInvoiceConfig.findUnique({
        where: { sellerId: order.sellerId },
      });
      if (config && !config.allowRetail) throw new InvoiceError("billing_retail_disabled");
    }
    const after = { ...parsed.value, revision: before.revision + 1 };
    await tx.order.update({
      where: { id: order.id },
      data: { billingDetails: json(after) },
    });
    await audit(tx, input.actor, order.id, "order.billing", "Updated invoice recipient details", {
      before,
      after,
    });
    return after;
  });
}

export async function recordFinanceEvent(input: {
  orderId: string;
  type: "arrived" | "refused" | "redelivery" | "handover_corrected" | "refund";
  actor: Actor;
  occurredAt?: Date;
  note?: string;
  amount?: number;
  method?: string;
  idempotencyKey?: string;
}) {
  const occurredAt = input.occurredAt || new Date();
  if (!Number.isFinite(occurredAt.getTime()) || occurredAt.getTime() > Date.now() + 60_000) {
    throw new InvoiceError("invalid_time");
  }
  const note = (input.note || "").trim().slice(0, 1000);
  if (["refused", "handover_corrected", "refund"].includes(input.type) && !note) {
    throw new InvoiceError("reason_required");
  }
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, input.orderId);
    const order = await loadOrder(tx, input.orderId);
    if (input.idempotencyKey) {
      const existing = await tx.orderFinanceEvent.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        if (existing.orderId !== order.id) throw new InvoiceError("duplicate_key");
        return existing;
      }
    }
    const state = evaluateInvoice({
      order,
      events: order.financeEvents,
      history: order.statusHistory,
      invoices: order.invoices,
    });

    if (input.type === "refund") {
      const { paymentSummary } = await import("./evaluation");
      const payments = await tx.orderPayment.findMany({ where: { orderId: order.id } });
      const summary = paymentSummary(order, payments, order.financeEvents);
      const amount = input.amount || 0;
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new InvoiceError("refund_amount");
      if (amount > summary.received - summary.refunds) throw new InvoiceError("refund_amount");
    } else {
      if (order.status === "cancelled") throw new InvoiceError("order_cancelled");
      if (input.type === "handover_corrected") {
        if (!state.handover.handedOverAt) throw new InvoiceError("awaiting_handover");
        if (occurredAt.getTime() < order.createdAt.getTime() - 60_000) {
          throw new InvoiceError("invalid_time");
        }
        if (order.invoices.some((i) => i.mode === "official")) {
          throw new InvoiceError("billing_locked");
        }
      }
      if (input.type === "redelivery" && state.handover.delivery !== "refused") {
        throw new InvoiceError("invalid_delivery_event");
      }
      if (input.type === "arrived" && state.handover.handedOverAt) {
        throw new InvoiceError("invalid_delivery_event");
      }
    }

    const event = await tx.orderFinanceEvent.create({
      data: {
        orderId: order.id,
        type: input.type,
        occurredAt,
        amount: input.type === "refund" ? input.amount : null,
        method: input.type === "refund" ? input.method || "other" : null,
        note: note || null,
        actor: `staff:${input.actor.id}`,
        idempotencyKey: input.idempotencyKey || null,
      },
    });
    if (input.type === "refund" || input.type === "refused") {
      await tx.invoice.updateMany({
        where: { orderId: order.id, status: { not: "replaced" } },
        data: { needsReview: true, reviewReason: input.type },
      });
    }
    await audit(tx, input.actor, order.id, `order.finance.${input.type}`, `Recorded ${input.type}`, {
      eventId: event.id,
      occurredAt: occurredAt.toISOString(),
      amount: event.amount,
      note,
    });
    return event;
  });
}

/** Fill in an unresolved invoice name without changing customer-facing order names or issued invoices. */
export async function clarifyInvoiceItemName(input: {
  orderId: string;
  itemId: string;
  nameVi: string;
  actor: Actor;
}) {
  if (!["owner", "manager"].includes(input.actor.role)) throw new InvoiceError("forbidden");
  const nameVi = input.nameVi.trim();
  if (!nameVi || nameVi.length > 250) throw new InvoiceError("vietnamese_name_required");
  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, input.orderId);
    const item = await tx.orderItem.findFirst({
      where: { id: input.itemId, orderId: input.orderId },
    });
    if (!item) throw new InvoiceError("order_not_found");
    const [resolved] = await resolveVietnameseItemNames(tx, [item]);
    if (resolved.nameVi) throw new InvoiceError("vietnamese_name_conflict");
    await tx.orderItem.update({ where: { id: item.id }, data: { nameVi } });
    await audit(tx, input.actor, input.orderId, "order.invoice.name", "Clarified Vietnamese invoice item name", {
      itemId: item.id,
      nameVi,
    });
  });
}

type IssueOptions = {
  orderId: string;
  provider: InvoiceProvider;
  actor?: Actor | null;
  timeoutMs?: number;
  correction?: {
    kind: "adjustment" | "replacement";
    invoiceId: string;
    reason: string;
    requestKey: string;
    /** Signed VND difference for an adjustment. */
    adjustmentAmount?: number;
    billing?: unknown;
  };
};

function assertProviderAllowed(provider: InvoiceProvider) {
  if (provider.mode === "official" && !OFFICIAL_INVOICE_API_ENABLED) {
    throw new InvoiceError("official_issuance_disabled");
  }
  if (provider.mode === "test" && provider.name !== "mock") {
    throw new InvoiceError("test_provider_required");
  }
}

async function prepareSnapshot(tx: Tx, orderId: string, correction?: IssueOptions["correction"]) {
  const order = await loadOrder(tx, orderId);
  const config = order.sellerId
    ? await tx.sellerInvoiceConfig.findUnique({ where: { sellerId: order.sellerId } })
    : null;
  const evaluation = evaluateInvoice({
    order,
    events: order.financeEvents,
    history: order.statusHistory,
    invoices: order.invoices,
    config,
  });
  if (!evaluation.seller) throw new InvoiceError(evaluation.blockers.find((b) => b.startsWith("seller_")) || "seller_missing");

  let billing = evaluation.billing;
  let original: (typeof order.invoices)[number] | undefined;
  if (correction) {
    original = order.invoices.find((i) => i.id === correction.invoiceId);
    if (!original) throw new InvoiceError("invoice_not_found");
    if (!["issued", "adjusted"].includes(original.status)) {
      throw new InvoiceError("correction_not_allowed");
    }
    if (!correction.reason.trim()) throw new InvoiceError("reason_required");
    if (correction.billing !== undefined) {
      const parsed = parseBilling(correction.billing);
      if (!parsed.ok) throw new InvoiceError(`billing_${parsed.errors[0]}`);
      billing = parsed.value;
    } else {
      billing = readBilling(original.buyerSnapshot);
    }
  } else if (!evaluation.canIssue) {
    throw new InvoiceError(evaluation.blockers[0] || "invoice_exists");
  }

  const seller = original
    ? (original.sellerSnapshot as unknown as SellerSnapshot)
    : evaluation.seller;
  if (seller.sellerId !== order.sellerId) throw new InvoiceError("seller_mismatch");
  const handedOverAt = original?.handedOverAt || evaluation.handover.handedOverAt;
  if (!handedOverAt) throw new InvoiceError("awaiting_handover");

  const rules = await tx.sellerTaxRule.findMany({ where: { sellerId: seller.sellerId } });
  const correctionNames = correction && original
    ? await resolveCorrectionNames(tx, order.items, original.lines as unknown as InvoiceLine[])
    : null;
  const invoiceItems = correction?.kind === "replacement" && correctionNames
    ? correctionNames.replacementItems
    : await resolveVietnameseItemNames(tx, order.items);
  let built = buildInvoiceLines({ ...order, items: invoiceItems }, seller.sellerId, rules, handedOverAt);
  let total = order.deliveryTotal;

  if (correction?.kind === "adjustment" && original) {
    const delta = correction.adjustmentAmount;
    if (delta === undefined || !Number.isSafeInteger(delta) || delta === 0) {
      throw new InvoiceError("adjustment_amount");
    }
    const related = order.invoices.filter(
      (i) =>
        i.mode === original!.mode &&
        i.kind === "adjustment" &&
        i.originalId === original!.id &&
        ["issued", "adjusted", "processing"].includes(i.status),
    );
    const effective = original.total + related.reduce((sum, i) => sum + i.total, 0);
    if (effective + delta < 0) throw new InvoiceError("adjustment_amount");
    total = delta;
    // An adjustment line inherits tax only when the original document used one uniform rule.
    const originalLines = original.lines as unknown as InvoiceLine[];
    const ruleIds = new Set(originalLines.map((l) => l.taxRuleId));
    const originalRule =
      ruleIds.size === 1 && originalLines[0]?.taxRuleId
        ? rules.find((r) => r.id === originalLines[0].taxRuleId)
        : undefined;
    const { calculateTax } = await import("./tax");
    const magnitude = Math.abs(delta);
    const tax = originalRule ? calculateTax(magnitude, originalRule) : null;
    const sign = delta < 0 ? -1 : 1;
    const line: InvoiceLine = {
      name: correctionNames?.adjustmentName || "",
      ...(correctionNames && !correctionNames.adjustmentNeedsReview
        ? { nameLanguage: "vi" as const }
        : { nameNeedsReview: true }),
      slug: "adjustment",
      category: originalLines[0]?.category || "product",
      unit: "lần",
      quantity: 1,
      unitPrice: delta,
      discount: 0,
      amount: delta,
      taxRuleId: originalRule?.id || null,
      taxTreatment: originalRule?.treatment || null,
      rateBasisPoints: originalRule?.rateBasisPoints ?? null,
      priceMode: originalRule?.priceMode || null,
      netAmount: tax ? sign * tax.netAmount : null,
      taxAmount: tax ? sign * tax.taxAmount : null,
    };
    built = {
      lines: [line],
      taxTotal: line.taxAmount,
      errors: [
        ...(originalRule ? [] : ["tax_unconfigured"]),
        ...(line.nameNeedsReview ? ["vietnamese_name_required"] : []),
      ],
    };
  }
  return { order, config, seller, billing, handedOverAt, built, total, original };
}

function contextFor(
  sellerId: string,
  provider: string,
  config: {
    externalAccount: string;
    invoiceSeries: string;
    invoiceTemplate: string;
    credentialRef: string;
    certificateRef: string;
  } | null,
): ProviderContext {
  return {
    sellerId,
    provider,
    account: config?.externalAccount || "",
    series: config?.invoiceSeries || "",
    template: config?.invoiceTemplate || "",
    credentialRef: config?.credentialRef || "",
    certificateRef: config?.certificateRef || "",
  };
}

async function payloadFor(invoiceId: string): Promise<{
  payload: InvoicePayload;
  context: ProviderContext;
}> {
  const invoice = await prisma.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: {
      order: { select: { reference: true, saleCode: true } },
      original: true,
    },
  });
  const config = await prisma.sellerInvoiceConfig.findUnique({
    where: { sellerId: invoice.sellerId },
  });
  const context = contextFor(invoice.sellerId, invoice.provider, config);
  if (invoice.mode === "official") {
    if (
      !config ||
      config.provider !== invoice.provider ||
      config.externalAccount !== invoice.providerAccount
    ) {
      throw new InvoiceError("provider_config_changed");
    }
    context.series = invoice.invoiceSeries || context.series;
    context.template = invoice.invoiceTemplate || context.template;
  }
  let buyer = readBilling(invoice.buyerSnapshot);
  if (invoice.mode === "test") {
    // Never transmit real customer details to a test adapter.
    buyer =
      buyer.type === "retail"
        ? emptyBilling()
        : {
            ...emptyBilling(),
            type: buyer.type,
            name: "TEST BUYER",
            country: buyer.country,
            taxId: buyer.type === "business" ? "TEST" : "",
            address: buyer.type === "business" ? "TEST ADDRESS" : "",
          };
  }
  return {
    context,
    payload: {
      idempotencyKey: invoice.idempotencyKey,
      mode: invoice.mode as "official" | "test",
      kind: invoice.kind as InvoicePayload["kind"],
      orderReference:
        invoice.mode === "test"
          ? `TEST-${invoice.orderId}`
          : invoice.order.saleCode || invoice.order.reference,
      seller: invoice.sellerSnapshot as unknown as SellerSnapshot,
      buyer,
      lines: invoice.lines as unknown as InvoiceLine[],
      currency: invoice.currency,
      total: invoice.total,
      taxTotal: invoice.taxTotal,
      handedOverAt: (invoice.handedOverAt || invoice.createdAt).toISOString(),
      ...(invoice.original
        ? {
            original: {
              providerReference: invoice.original.providerReference,
              invoiceNumber: invoice.original.invoiceNumber,
              invoiceSeries: invoice.original.invoiceSeries,
            },
          }
        : {}),
      ...(invoice.reason ? { reason: invoice.reason } : {}),
    },
  };
}

function safeError(error: unknown) {
  if (error instanceof ProviderTimeoutError) return "provider_timeout";
  if (error instanceof InvoiceError || error instanceof ProviderRejectedError) {
    return error.message.slice(0, 300);
  }
  // Do not persist arbitrary provider responses, which may contain secrets or personal data.
  return "provider_error";
}

function safeUrl(value: string | undefined) {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

async function applyResult(
  invoiceId: string,
  attemptId: string,
  result: ProviderResult,
  provider: InvoiceProvider,
  context: ProviderContext,
  timeoutMs: number,
) {
  if (result.state === "issued") {
    if (!result.invoiceNumber || !result.providerReference || !Number.isFinite(Date.parse(result.issuedAt))) {
      throw new InvoiceError("provider_invalid_response");
    }
    let documents: Awaited<ReturnType<InvoiceProvider["getDocuments"]>> = {};
    let documentError: string | null = null;
    try {
      documents = await withTimeout(
        (signal) => provider.getDocuments(context, result.providerReference, signal),
        timeoutMs,
      );
    } catch {
      documentError = "documents_unavailable";
    }
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    await prisma.$transaction(async (tx) => {
      await lockOrder(tx, invoice.orderId);
      const current = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
      if (!["issued", "adjusted", "replaced"].includes(current.status)) {
        await tx.invoice.update({
          where: { id: invoiceId },
          data: {
            status: "issued",
            providerReference: result.providerReference,
            invoiceNumber: result.invoiceNumber,
            invoiceSeries: result.invoiceSeries,
            invoiceTemplate: result.invoiceTemplate,
            taxAuthorityCode: result.taxAuthorityCode,
            issuedAt: new Date(result.issuedAt),
            pdfData: documents.pdf ? Buffer.from(documents.pdf) : undefined,
            xmlData: documents.xml,
            pdfUrl: safeUrl(documents.pdfUrl),
            xmlUrl: safeUrl(documents.xmlUrl),
            viewUrl: safeUrl(documents.viewUrl),
            lastError: documentError,
          },
        });
        if (current.originalId) {
          await tx.invoice.update({
            where: { id: current.originalId },
            data: { status: current.kind === "replacement" ? "replaced" : "adjusted" },
          });
        }
        await audit(tx, null, current.orderId, "order.invoice.issued", `Invoice ${current.mode} issued`, {
          invoiceId,
          kind: current.kind,
          mode: current.mode,
        });
      }
      await tx.invoiceAttempt.update({
        where: { id: attemptId },
        data: { status: "issued", finishedAt: new Date() },
      });
    });
    return;
  }

  const failed = result.state === "rejected";
  const error = failed ? result.error.slice(0, 300) : result.state === "not_found" ? "provider_not_found" : null;
  await prisma.$transaction([
    prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: failed ? "failed" : "processing",
        lastError: error,
        ...(result.state === "processing" && result.providerReference
          ? { providerReference: result.providerReference }
          : {}),
      },
    }),
    prisma.invoiceAttempt.update({
      where: { id: attemptId },
      data: {
        status: failed ? "failed" : "unknown",
        error,
        finishedAt: new Date(),
      },
    }),
  ]);
}

/** Create and submit one invoice. Repeated calls return the existing original invoice. */
export async function issueInvoice(options: IssueOptions) {
  const { provider, correction } = options;
  assertProviderAllowed(provider);
  const mode = provider.mode;

  const created = await prisma.$transaction(async (tx) => {
    await lockOrder(tx, options.orderId);
    const key = correction
      ? `${mode}:${options.orderId}:correction:${correction.requestKey}`
      : `${mode}:${options.orderId}:original`;
    if (correction && !correction.requestKey.trim()) throw new InvoiceError("duplicate_key");
    const existing = await tx.invoice.findUnique({ where: { idempotencyKey: key } });
    if (existing) return { invoiceId: existing.id, attemptId: null as string | null };

    if (correction) {
      const target = await tx.invoice.findUnique({ where: { id: correction.invoiceId } });
      if (!target || target.orderId !== options.orderId || target.mode !== mode) {
        throw new InvoiceError("invoice_not_found");
      }
      const pending = await tx.invoice.findFirst({
        where: {
          originalId: target.id,
          status: { in: ["processing", "failed"] },
        },
      });
      if (pending) throw new InvoiceError("correction_pending");
    }

    const snap = await prepareSnapshot(tx, options.orderId, correction);
    const fatal = snap.built.errors.filter(
      (e) => mode === "official" || !["tax_unconfigured"].includes(e),
    );
    if (fatal.length) throw new InvoiceError(fatal[0]);
    if (mode === "official") {
      if (
        !snap.config ||
        snap.config.status !== "ready" ||
        snap.config.provider !== provider.name ||
        !snap.config.taxRegime
      ) {
        throw new InvoiceError("provider_disabled");
      }
      if (!snap.order.financeTracked) throw new InvoiceError("historical_order");
    }

    const invoice = await tx.invoice.create({
      data: {
        orderId: snap.order.id,
        sellerId: snap.seller.sellerId,
        mode,
        kind: correction?.kind || "original",
        status: "processing",
        idempotencyKey: key,
        originalId: snap.original?.id || null,
        reason: correction?.reason.trim().slice(0, 1000) || null,
        provider: provider.name,
        providerAccount: mode === "test" ? `test:${snap.seller.sellerId}` : snap.config!.externalAccount,
        invoiceSeries: mode === "official" ? snap.config?.invoiceSeries || null : null,
        invoiceTemplate: mode === "official" ? snap.config?.invoiceTemplate || null : null,
        total: snap.total,
        taxTotal: snap.built.taxTotal,
        sellerSnapshot: json(snap.seller),
        buyerSnapshot: json(snap.billing),
        lines: json(snap.built.lines),
        taxSnapshot: json({
          regime: snap.config?.taxRegime || "",
          rounding: "vnd_half_up_per_line",
          errors: snap.built.errors,
        }),
        handedOverAt: snap.handedOverAt,
        attempts: { create: { operation: correction?.kind || "issue" } },
      },
      include: { attempts: true },
    });
    await audit(tx, options.actor || null, snap.order.id, "order.invoice.start", "Started invoice issuance", {
      invoiceId: invoice.id,
      mode,
      kind: invoice.kind,
    });
    return { invoiceId: invoice.id, attemptId: invoice.attempts[0].id as string | null };
  });

  if (!created.attemptId) {
    return prisma.invoice.findUniqueOrThrow({ where: { id: created.invoiceId } });
  }
  return sendInvoice(created.invoiceId, created.attemptId, provider, options.timeoutMs ?? 10_000);
}

async function sendInvoice(
  invoiceId: string,
  attemptId: string,
  provider: InvoiceProvider,
  timeoutMs: number,
) {
  let submitted = false;
  try {
    const { payload, context } = await payloadFor(invoiceId);
    if (
      payload.lines.some(
        (line) => line.nameLanguage !== "vi" || line.nameNeedsReview || !line.name.trim(),
      )
    ) {
      throw new ProviderRejectedError("vietnamese_name_required");
    }
    const errors = await provider.validate(context, payload);
    if (errors.length) throw new ProviderRejectedError(errors.join(","));
    submitted = true;
    const result = await withTimeout((signal) => {
      if (payload.kind === "adjustment") return provider.adjust(context, payload, signal);
      if (payload.kind === "replacement") return provider.replace(context, payload, signal);
      return provider.issue(context, payload, signal);
    }, timeoutMs);
    await applyResult(invoiceId, attemptId, result, provider, context, timeoutMs);
  } catch (error) {
    await recordFailure(invoiceId, attemptId, error, submitted);
  }
  return prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
}

async function recordFailure(invoiceId: string, attemptId: string, error: unknown, submitted: boolean) {
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  if (["issued", "adjusted", "replaced"].includes(invoice.status)) return;
  const definitive = error instanceof ProviderRejectedError || !submitted;
  const message = safeError(error);
  await prisma.$transaction([
    prisma.invoice.update({
      where: { id: invoiceId },
      data: { status: definitive ? "failed" : "processing", lastError: message },
    }),
    prisma.invoiceAttempt.update({
      where: { id: attemptId },
      data: {
        status: definitive ? "failed" : "unknown",
        error: message,
        finishedAt: new Date(),
      },
    }),
  ]);
}

/**
 * Reconcile first. Resend only when the provider confirms it has no record,
 * always using the same idempotency key and frozen snapshot.
 */
export async function reconcileInvoice(input: {
  invoiceId: string;
  provider: InvoiceProvider;
  retry?: boolean;
  timeoutMs?: number;
}) {
  const { provider } = input;
  assertProviderAllowed(provider);
  const timeoutMs = input.timeoutMs ?? 10_000;
  const initial = await prisma.invoice.findUniqueOrThrow({ where: { id: input.invoiceId } });
  if (initial.mode !== provider.mode || initial.provider !== provider.name) {
    throw new InvoiceError("provider_mismatch");
  }

  const claim = await prisma.$transaction(async (tx) => {
    await lockOrder(tx, initial.orderId);
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: initial.id } });
    if (["issued", "adjusted", "replaced"].includes(invoice.status)) return null;
    const active = await tx.invoiceAttempt.findFirst({
      where: {
        invoiceId: invoice.id,
        status: "processing",
        startedAt: { gt: new Date(Date.now() - Math.max(120_000, timeoutMs * 4)) },
      },
    });
    if (active) return null;
    const attempt = await tx.invoiceAttempt.create({
      data: { invoiceId: invoice.id, operation: "reconcile", status: "processing" },
    });
    await tx.invoice.update({ where: { id: invoice.id }, data: { status: "processing" } });
    return { attemptId: attempt.id, previousStatus: invoice.status };
  });
  if (!claim) return prisma.invoice.findUniqueOrThrow({ where: { id: initial.id } });

  try {
    const { payload, context } = await payloadFor(initial.id);
    const status = await withTimeout(
      (signal) =>
        provider.getStatus(
          context,
          {
            idempotencyKey: payload.idempotencyKey,
            providerReference: initial.providerReference,
          },
          signal,
        ),
      timeoutMs,
    );
    if (status.state === "not_found" && input.retry) {
      const order = await prisma.order.findUniqueOrThrow({
        where: { id: initial.orderId },
        include: invoiceOrderInclude,
      });
      if (initial.kind === "original") {
        const evaluation = evaluateInvoice({
          order,
          events: order.financeEvents,
          history: order.statusHistory,
        });
        if (evaluation.blockers.length) {
          throw new ProviderRejectedError(evaluation.blockers[0]);
        }
      }
      return sendInvoice(initial.id, claim.attemptId, provider, timeoutMs);
    }
    if (status.state === "not_found" && claim.previousStatus === "failed") {
      await applyResult(
        initial.id,
        claim.attemptId,
        { state: "rejected", error: initial.lastError || "provider_not_found" },
        provider,
        context,
        timeoutMs,
      );
    } else {
      await applyResult(initial.id, claim.attemptId, status, provider, context, timeoutMs);
    }
  } catch (error) {
    // A failed lookup does not prove the original request was rejected.
    const definitive = error instanceof ProviderRejectedError;
    await recordFailure(initial.id, claim.attemptId, error, !definitive);
  }
  return prisma.invoice.findUniqueOrThrow({ where: { id: initial.id } });
}

export async function refreshInvoiceDocuments(input: {
  invoiceId: string;
  provider: InvoiceProvider;
  timeoutMs?: number;
}) {
  assertProviderAllowed(input.provider);
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: input.invoiceId } });
  if (
    invoice.mode !== input.provider.mode ||
    invoice.provider !== input.provider.name ||
    !invoice.providerReference ||
    !["issued", "adjusted", "replaced"].includes(invoice.status)
  ) {
    throw new InvoiceError("documents_unavailable");
  }
  const { context } = await payloadFor(invoice.id);
  const docs = await withTimeout(
    (signal) => input.provider.getDocuments(context, invoice.providerReference!, signal),
    input.timeoutMs ?? 10_000,
  );
  return prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      pdfData: docs.pdf ? Buffer.from(docs.pdf) : undefined,
      xmlData: docs.xml,
      pdfUrl: safeUrl(docs.pdfUrl),
      xmlUrl: safeUrl(docs.xmlUrl),
      viewUrl: safeUrl(docs.viewUrl),
      lastError: null,
    },
  });
}

/**
 * Record an invoice that the owner already issued manually in the provider's portal.
 * This does not issue anything and lets the register work before an API is connected.
 */
export async function registerExternalInvoice(input: {
  orderId: string;
  actor: Actor;
  invoiceNumber: string;
  invoiceSeries: string;
  invoiceTemplate?: string;
  taxAuthorityCode?: string;
  issuedAt: Date;
  viewUrl?: string;
  pdfData?: Uint8Array;
  xmlData?: string;
  /** Total printed on the externally issued document. */
  documentTotal: number;
  /** Seller shown to the administrator when registering the document. */
  confirmedSellerId?: string;
  /** Explicitly register a mismatched document for financial review. */
  acceptMismatchForReview?: boolean;
  correction?: {
    kind: "adjustment" | "replacement";
    invoiceId: string;
    reason: string;
    adjustmentAmount?: number;
    billing?: unknown;
  };
}) {
  if (input.actor.role !== "owner") throw new InvoiceError("forbidden");
  const number = input.invoiceNumber.trim();
  const series = input.invoiceSeries.trim();
  if (!number || !series || number.length > 64 || series.length > 64) {
    throw new InvoiceError("external_number_required");
  }
  if (!Number.isFinite(input.issuedAt.getTime()) || input.issuedAt.getTime() > Date.now() + 60_000) {
    throw new InvoiceError("invalid_time");
  }
  if (input.viewUrl && !safeUrl(input.viewUrl)) throw new InvoiceError("invalid_url");
  if (!Number.isSafeInteger(input.documentTotal)) throw new InvoiceError("document_amount_mismatch");
  if (!input.correction && input.documentTotal < 0) throw new InvoiceError("document_amount_mismatch");

  return prisma.$transaction(async (tx) => {
    await lockOrder(tx, input.orderId);
    const order = await loadOrder(tx, input.orderId);
    // Serialize registrations for the same seller to prevent duplicate document numbers.
    if (order.sellerId) {
      await tx.$queryRaw`SELECT "id" FROM "Seller" WHERE "id" = ${order.sellerId} FOR NO KEY UPDATE`;
    }
    if (input.confirmedSellerId !== undefined && input.confirmedSellerId !== order.sellerId) {
      throw new InvoiceError("seller_mismatch");
    }
    const candidates = await tx.invoice.findMany({
      where: {
        sellerId: order.sellerId || "",
        mode: "official",
        invoiceSeries: { equals: series, mode: "insensitive" },
      },
      select: { id: true, invoiceNumber: true },
    });
    if (candidates.some((i) => i.invoiceNumber && sameInvoiceNumber(i.invoiceNumber, number))) {
      throw new InvoiceError("duplicate_invoice_number");
    }

    let correction: IssueOptions["correction"];
    if (input.correction) {
      const target = order.invoices.find((i) => i.id === input.correction!.invoiceId);
      if (!target || target.mode !== "official") throw new InvoiceError("invoice_not_found");
      correction = { ...input.correction, requestKey: randomUUID() };
    } else if (order.invoices.some((i) => i.mode === "official" && i.kind === "original")) {
      throw new InvoiceError("invoice_exists");
    }

    const snap = await prepareSnapshot(tx, input.orderId, correction);
    const fatal = snap.built.errors.filter((e) =>
      ["amount_mismatch", "amount_invalid"].includes(e),
    );
    if (fatal.length) throw new InvoiceError(fatal[0]);

    if (input.xmlData) {
      const xml = readExternalInvoiceXml(input.xmlData);
      const issuedDay = new Date(input.issuedAt.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const xmlTotalMatches =
        xml.total === null ||
        xml.total === input.documentTotal ||
        (correction?.kind === "adjustment" &&
          input.documentTotal < 0 &&
          xml.total === Math.abs(input.documentTotal));
      if (
        xml.invalidTotal ||
        !xmlTotalMatches ||
        (xml.sellerTaxCode && xml.sellerTaxCode !== snap.seller.taxCode) ||
        (xml.number && !sameInvoiceNumber(xml.number, number)) ||
        (xml.series && xml.series.toUpperCase() !== series.toUpperCase()) ||
        (xml.date && xml.date.slice(0, 10) !== issuedDay)
      ) {
        throw new InvoiceError("document_xml_mismatch");
      }
    }

    const mismatch = input.documentTotal !== snap.total;
    if (mismatch && !input.acceptMismatchForReview) {
      await tx.orderFinanceEvent.create({
        data: {
          orderId: order.id,
          type: "invoice_mismatch",
          occurredAt: new Date(),
          amount: input.documentTotal,
          note: `${series} / ${number}: ${input.documentTotal} VND; ${snap.total} VND`,
          actor: `staff:${input.actor.id}`,
        },
      });
      await audit(tx, input.actor, order.id, "order.invoice.mismatch", "Invoice document amount differs from order", {
        invoiceNumber: number,
        invoiceSeries: series,
        documentTotal: input.documentTotal,
        expectedTotal: snap.total,
      });
      return { id: null, mismatch: true as const };
    }

    const invoice = await tx.invoice.create({
      data: {
        orderId: order.id,
        sellerId: snap.seller.sellerId,
        mode: "official",
        kind: correction?.kind || "original",
        status: "issued",
        idempotencyKey: correction
          ? `official:${order.id}:correction:${correction.requestKey}`
          : `official:${order.id}:original`,
        originalId: snap.original?.id || null,
        reason: correction?.reason.trim() || null,
        provider: "external",
        providerAccount: snap.config?.externalAccount || "",
        invoiceNumber: number,
        invoiceSeries: series,
        invoiceTemplate: input.invoiceTemplate?.trim().slice(0, 64) || null,
        taxAuthorityCode: input.taxAuthorityCode?.trim().slice(0, 128) || null,
        total: input.documentTotal,
        taxTotal: mismatch ? null : snap.built.taxTotal,
        needsReview: mismatch,
        reviewReason: mismatch ? "invoice_amount_mismatch" : null,
        sellerSnapshot: json(snap.seller),
        buyerSnapshot: json(snap.billing),
        lines: json(snap.built.lines),
        taxSnapshot: json({
          regime: snap.config?.taxRegime || "",
          rounding: "vnd_half_up_per_line",
          errors: snap.built.errors,
          source: "external",
          documentTotal: input.documentTotal,
          expectedTotal: snap.total,
          amountMismatch: mismatch,
        }),
        handedOverAt: snap.handedOverAt,
        issuedAt: input.issuedAt,
        viewUrl: safeUrl(input.viewUrl),
        pdfData: input.pdfData ? Buffer.from(input.pdfData) : undefined,
        xmlData: input.xmlData || null,
      },
      select: { id: true },
    });
    if (snap.original) {
      await tx.invoice.update({
        where: { id: snap.original.id },
        data: {
          status: correction!.kind === "replacement" ? "replaced" : "adjusted",
          needsReview: false,
          reviewReason: null,
        },
      });
    }
    await audit(tx, input.actor, order.id, "order.invoice.external", "Registered externally issued invoice", {
      invoiceId: invoice.id,
      invoiceNumber: number,
      invoiceSeries: series,
      kind: correction?.kind || "original",
    });
    return invoice;
  });
}

export type { BillingDetails };
