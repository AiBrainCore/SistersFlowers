"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { canEditBilling, findFinanceOrder } from "@/lib/invoices/access";
import { billingFromForm } from "@/lib/invoices/billing";
import {
  InvoiceError,
  audit,
  clarifyInvoiceItemName,
  json,
  lockOrder,
  recordFinanceEvent,
  registerExternalInvoice,
  updateBilling,
} from "@/lib/invoices/engine";
import { parseVietnamTime } from "@/lib/invoices/labels";
import { isValidSecretReference } from "@/lib/invoices/provider";
import { TAX_CATEGORIES, TAX_TREATMENTS } from "@/lib/invoices/tax";
import { orderMatchesCityScope } from "@/lib/staff-roles";

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

function finish(orderId: string, returnTo: string, error?: string): never {
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/invoices");
  revalidatePath(`/admin/invoices/${orderId}`);
  const base = returnTo === "order" ? `/admin/orders/${orderId}` : `/admin/invoices/${orderId}`;
  redirect(`${base}?${error ? `invoiceError=${encodeURIComponent(error)}` : "invoiceSaved=1"}`);
}

function errorCode(error: unknown) {
  if (error instanceof InvoiceError) return error.code;
  if (error instanceof Error && error.message.includes("invoice_billing_locked")) return "billing_locked";
  if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2002") {
    return "duplicate_invoice_number";
  }
  console.error("[invoices] action failed", error instanceof Error ? error.name : "unknown");
  return "unknown";
}

export async function saveOrderBillingAction(form: FormData) {
  const staff = await requireStaff();
  const orderId = str(form, "orderId");
  if (!canEditBilling(staff.role) || !(await findFinanceOrder(staff, orderId))) {
    redirect("/admin?denied=1");
  }
  let error: string | undefined;
  try {
    const billing = billingFromForm(form);
    if (!billing) throw new InvoiceError("billing_type");
    const revision = Number(str(form, "revision"));
    await updateBilling({
      orderId,
      billing,
      actor: staff,
      expectedRevision: Number.isInteger(revision) ? revision : -1,
    });
  } catch (e) {
    error = errorCode(e);
  }
  finish(orderId, str(form, "returnTo"), error);
}

export async function clarifyInvoiceItemNameAction(form: FormData) {
  const staff = await requireStaff();
  const orderId = str(form, "orderId");
  if (!canEditBilling(staff.role) || !(await findFinanceOrder(staff, orderId))) {
    redirect("/admin?denied=1");
  }
  let error: string | undefined;
  try {
    await clarifyInvoiceItemName({
      orderId,
      itemId: str(form, "itemId"),
      nameVi: str(form, "nameVi"),
      actor: staff,
    });
  } catch (e) {
    error = errorCode(e);
  }
  finish(orderId, "invoice", error);
}

export async function recordFinanceEventAction(form: FormData) {
  const staff = await requireStaff();
  const orderId = str(form, "orderId");
  const type = str(form, "type");
  const allowed = ["arrived", "refused", "redelivery", "handover_corrected", "refund"] as const;
  if (!(allowed as readonly string[]).includes(type)) redirect("/admin?denied=1");

  const manager = canEditBilling(staff.role);
  if (manager) {
    if (!(await findFinanceOrder(staff, orderId))) redirect("/admin?denied=1");
  } else {
    // Florists can record delivery exceptions, but cannot record refunds or correct handover time.
    if (staff.role !== "florist" || !["arrived", "refused", "redelivery"].includes(type)) {
      redirect("/admin?denied=1");
    }
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { branch: { include: { city: true } } },
    });
    if (!order || !orderMatchesCityScope(staff.cityScope, order)) redirect("/admin?denied=1");
  }

  let error: string | undefined;
  try {
    const rawAmount = str(form, "amount");
    const nonce = str(form, "nonce");
    await recordFinanceEvent({
      orderId,
      type: type as (typeof allowed)[number],
      actor: staff,
      occurredAt: parseVietnamTime(str(form, "occurredAt")),
      note: str(form, "note"),
      amount: type === "refund" && /^\d+$/.test(rawAmount) ? Number(rawAmount) : undefined,
      method: ["cash", "transfer", "other"].includes(str(form, "method")) ? str(form, "method") : "other",
      idempotencyKey: nonce ? `event:${orderId}:${nonce.slice(0, 100)}` : undefined,
    });
  } catch (e) {
    error = errorCode(e);
  }
  finish(orderId, str(form, "returnTo"), error);
}

async function upload(form: FormData, key: string, kind: "pdf" | "xml") {
  const file = form.get(key);
  if (!file || typeof file === "string" || file.size === 0) return undefined;
  const limit = kind === "pdf" ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
  if (file.size > limit) throw new InvoiceError("invalid_file");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (kind === "pdf") {
    if (Buffer.from(bytes.subarray(0, 5)).toString("ascii") !== "%PDF-") {
      throw new InvoiceError("invalid_file");
    }
    return bytes;
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!/^\s*(<\?xml[^>]*>\s*)?</.test(text.replace(/^\uFEFF/, "")) || /<!DOCTYPE|<!ENTITY/i.test(text)) {
    throw new InvoiceError("invalid_file");
  }
  return bytes;
}

export async function registerExternalInvoiceAction(form: FormData) {
  const staff = await requireStaff({ minRole: "owner" });
  const orderId = str(form, "orderId");
  if (!(await findFinanceOrder(staff, orderId))) redirect("/admin?denied=1");
  let error: string | undefined;
  try {
    const documentTotalRaw = str(form, "documentTotal");
    if (!/^-?\d+$/.test(documentTotalRaw)) throw new InvoiceError("document_amount_mismatch");
    const confirmedSellerId = str(form, "confirmedSellerId");
    if (form.get("confirmSeller") !== "on" || !confirmedSellerId) {
      throw new InvoiceError("seller_mismatch");
    }
    const pdfData = await upload(form, "pdf", "pdf");
    const xml = await upload(form, "xml", "xml");
    const kind = str(form, "kind") || "original";
    if (!["original", "adjustment", "replacement"].includes(kind)) {
      throw new InvoiceError("correction_not_allowed");
    }
    const deltaRaw = str(form, "adjustmentAmount");
    const billing = billingFromForm(form);
    const registered = await registerExternalInvoice({
      orderId,
      documentTotal: Number(documentTotalRaw),
      confirmedSellerId,
      acceptMismatchForReview: form.get("acceptMismatchForReview") === "on",
      actor: staff,
      invoiceNumber: str(form, "invoiceNumber"),
      invoiceSeries: str(form, "invoiceSeries"),
      invoiceTemplate: str(form, "invoiceTemplate"),
      taxAuthorityCode: str(form, "taxAuthorityCode"),
      issuedAt: parseVietnamTime(str(form, "issuedAt")) || new Date(NaN),
      viewUrl: str(form, "viewUrl") || undefined,
      pdfData,
      xmlData: xml ? new TextDecoder().decode(xml) : undefined,
      correction:
        kind === "adjustment" || kind === "replacement"
          ? {
              kind,
              invoiceId: str(form, "invoiceId"),
              reason: str(form, "reason"),
              adjustmentAmount: /^-?\d+$/.test(deltaRaw) ? Number(deltaRaw) : undefined,
              billing: kind === "replacement" ? billing : undefined,
            }
          : undefined,
    });
    if (registered.id === null) error = "document_amount_mismatch";
  } catch (e) {
    error = errorCode(e);
  }
  finish(orderId, "invoice", error);
}

export async function markInvoiceReviewedAction(form: FormData) {
  const staff = await requireStaff({ minRole: "owner" });
  const orderId = str(form, "orderId");
  if (!(await findFinanceOrder(staff, orderId))) redirect("/admin?denied=1");
  let error: string | undefined;
  try {
    const note = str(form, "note");
    if (!note) throw new InvoiceError("reason_required");
    await prisma.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const invoice = await tx.invoice.findFirst({
        where: { id: str(form, "invoiceId"), orderId },
        select: { id: true, reviewReason: true },
      });
      if (!invoice) throw new InvoiceError("invoice_not_found");
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { needsReview: false, reviewReason: null },
      });
      await audit(tx, staff, orderId, "order.invoice.reviewed", "Reviewed invoice", json({
        invoiceId: invoice.id,
        previousReason: invoice.reviewReason,
        note: note.slice(0, 1000),
      }));
    });
  } catch (e) {
    error = errorCode(e);
  }
  finish(orderId, "invoice", error);
}

export async function saveSellerInvoiceSettingsAction(form: FormData) {
  const staff = await requireStaff({ minRole: "owner" });
  let error: string | undefined;
  try {
    const sellerId = str(form, "sellerId");
    const seller = await prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) throw new InvoiceError("invalid_settings");
    const data = {
      provider: str(form, "provider"),
      externalAccount: str(form, "externalAccount"),
      taxRegime: str(form, "taxRegime"),
      invoiceSeries: str(form, "invoiceSeries"),
      invoiceTemplate: str(form, "invoiceTemplate"),
      credentialRef: str(form, "credentialRef"),
      certificateRef: str(form, "certificateRef"),
      allowRetail: form.get("allowRetail") === "on",
    };
    if (
      Object.values(data).some((v) => typeof v === "string" && v.length > 200) ||
      !isValidSecretReference(data.credentialRef) ||
      !isValidSecretReference(data.certificateRef)
    ) {
      throw new InvoiceError("invalid_settings");
    }
    await prisma.$transaction(async (tx) => {
      // Prevent two sellers from sharing the same provider account or secret references.
      const others = await tx.sellerInvoiceConfig.findMany({ where: { sellerId: { not: sellerId } } });
      for (const other of others) {
        if (
          (data.externalAccount && data.provider === other.provider && data.externalAccount === other.externalAccount) ||
          (data.credentialRef && [other.credentialRef, other.certificateRef].includes(data.credentialRef)) ||
          (data.certificateRef && [other.credentialRef, other.certificateRef].includes(data.certificateRef))
        ) {
          throw new InvoiceError("invalid_settings");
        }
      }
      await tx.sellerInvoiceConfig.upsert({
        where: { sellerId },
        create: { sellerId, ...data, status: "disabled" },
        update: { ...data, status: "disabled" },
      });
      await tx.staffAuditLog.create({
        data: {
          staffId: staff.id,
          staffEmail: staff.email,
          staffName: staff.name,
          role: staff.role,
          action: "seller.invoice_settings",
          entityType: "seller",
          entityId: sellerId,
          summary: "Updated seller invoice settings",
          meta: json(data),
        },
      });
    });
  } catch (e) {
    error = errorCode(e);
  }
  revalidatePath("/admin/invoices/settings");
  redirect(`/admin/invoices/settings?${error ? `error=${error}` : "saved=1"}`);
}

function dateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(NaN);
  return new Date(`${value}T00:00:00+07:00`);
}

export async function addSellerTaxRuleAction(form: FormData) {
  const staff = await requireStaff({ minRole: "owner" });
  let error: string | undefined;
  try {
    const sellerId = str(form, "sellerId");
    const category = str(form, "category");
    const itemSlug = str(form, "itemSlug");
    const treatment = str(form, "treatment");
    const priceMode = str(form, "priceMode");
    const rateRaw = str(form, "rate").replace(",", ".");
    const validFrom = dateOnly(str(form, "validFrom"));
    const toRaw = str(form, "validTo");
    const validTo = toRaw ? dateOnly(toRaw) : null;
    const noRate = treatment === "exempt" || treatment === "not_subject";
    const rate = noRate ? null : Math.round(Number(rateRaw) * 100);
    if (
      !(TAX_CATEGORIES as string[]).includes(category) ||
      !(TAX_TREATMENTS as readonly string[]).includes(treatment) ||
      !["inclusive", "exclusive"].includes(priceMode) ||
      !Number.isFinite(validFrom.getTime()) ||
      (validTo && (!Number.isFinite(validTo.getTime()) || validTo <= validFrom)) ||
      itemSlug.length > 200 ||
      (!noRate && (!/^\d+(\.\d{1,2})?$/.test(rateRaw) || rate === null || rate < 0 || rate > 10000))
    ) {
      throw new InvoiceError("invalid_settings");
    }
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Seller" WHERE "id" = ${sellerId} FOR UPDATE`;
      const overlap = await tx.sellerTaxRule.findFirst({
        where: {
          sellerId,
          category,
          itemSlug,
          ...(validTo ? { validFrom: { lt: validTo } } : {}),
          OR: [{ validTo: null }, { validTo: { gt: validFrom } }],
        },
      });
      if (overlap) throw new InvoiceError("tax_conflict");
      const rule = await tx.sellerTaxRule.create({
        data: {
          sellerId,
          category,
          itemSlug,
          treatment,
          rateBasisPoints: rate,
          priceMode,
          validFrom,
          validTo,
          confirmedBy: staff.id,
        },
      });
      await tx.staffAuditLog.create({
        data: {
          staffId: staff.id,
          role: staff.role,
          action: "seller.tax_rule.create",
          entityType: "seller",
          entityId: sellerId,
          summary: "Added confirmed tax rule",
          meta: json(rule),
        },
      });
    });
  } catch (e) {
    error = errorCode(e);
  }
  revalidatePath("/admin/invoices/settings");
  redirect(`/admin/invoices/settings?${error ? `error=${error}` : "saved=1"}`);
}

export async function endSellerTaxRuleAction(form: FormData) {
  const staff = await requireStaff({ minRole: "owner" });
  let error: string | undefined;
  try {
    const id = str(form, "ruleId");
    const end = dateOnly(str(form, "validTo"));
    await prisma.$transaction(async (tx) => {
      const rule = await tx.sellerTaxRule.findUnique({ where: { id } });
      if (!rule || !Number.isFinite(end.getTime()) || end <= rule.validFrom) {
        throw new InvoiceError("invalid_settings");
      }
      await tx.$queryRaw`SELECT "id" FROM "Seller" WHERE "id" = ${rule.sellerId} FOR UPDATE`;
      // Ending a rule may only shorten its validity, preserving historical meaning.
      if (rule.validTo && end > rule.validTo) throw new InvoiceError("invalid_settings");
      await tx.sellerTaxRule.update({ where: { id }, data: { validTo: end } });
      await tx.staffAuditLog.create({
        data: {
          staffId: staff.id,
          role: staff.role,
          action: "seller.tax_rule.end",
          entityType: "seller",
          entityId: rule.sellerId,
          summary: "Ended tax rule",
          meta: json({ id, previous: rule.validTo, validTo: end }),
        },
      });
    });
  } catch (e) {
    error = errorCode(e);
  }
  revalidatePath("/admin/invoices/settings");
  redirect(`/admin/invoices/settings?${error ? `error=${error}` : "saved=1"}`);
}
