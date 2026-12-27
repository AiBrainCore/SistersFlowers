import type { AdminDictionary } from "@/i18n/admin-dictionaries";

export function invoiceMessage(code: string | null | undefined, t: AdminDictionary): string {
  if (!code) return "";
  const c = t.invoices;
  if (code.startsWith("billing_")) {
    const key = code.slice(8);
    if (key === "locked") return c.billingLocked;
    if (key === "conflict") return c.billingConflict;
    if (key in t.billing.errors) return t.billing.errors[key as keyof typeof t.billing.errors];
  }
  const map: Record<string, string> = {
    order_financial_history: c.deleteBlocked,
    document_amount_mismatch: c.documentMismatch,
    invoice_amount_mismatch: c.mismatchReview,
    document_xml_mismatch: c.xmlMismatch,
    order_cancelled: c.orderCancelled,
    delivery_refused: c.deliveryRefused,
    refused: c.deliveryRefused,
    redelivery: c.redelivery,
    awaiting_handover: c.awaitingHandover,
    seller_missing: c.sellerMissing,
    seller_mismatch: c.sellerMismatch,
    seller_changed: c.sellerMismatch,
    amount_invalid: c.amountInvalid,
    amount_mismatch: c.amountMismatch,
    service_timing_unconfirmed: c.serviceTiming,
    tax_unconfigured: c.taxUnconfigured,
    vietnamese_name_required: c.vietnameseNameRequired,
    vietnamese_name_conflict: c.vietnameseNameConflict,
    tax_conflict: c.taxConflict,
    tax_changes_price: c.taxChangesPrice,
    retail_disabled: t.billing.errors.retail_disabled,
    invalid_time: c.invalidTime,
    reason_required: c.reasonRequired,
    refund_amount: c.refundAmount,
    refund: c.refund,
    invalid_delivery_event: c.invalidDeliveryEvent,
    invoice_exists: c.duplicateInvoice,
    duplicate_invoice_number: c.duplicateInvoice,
    external_number_required: c.externalNumber,
    invalid_url: c.invalidUrl,
    invalid_file: c.invalidFile,
    adjustment_amount: c.adjustmentAmount,
    correction_not_allowed: c.correctionNotAllowed,
    correction_pending: c.correctionNotAllowed,
    invalid_settings: c.invalidSettings,
    provider_timeout: c.providerTimeout,
    provider_error: c.providerError,
    provider_invalid_response: c.providerError,
    provider_not_found: c.providerError,
    mock_rejected: c.providerError,
    documents_unavailable: c.documentsUnavailable,
    order_total_changed: c.orderTotalChanged,
    handover_reverted: c.handoverReverted,
  };
  return map[code] || c.genericError;
}

export function invoiceStatusLabel(status: string, t: AdminDictionary) {
  const c = t.invoices;
  const map: Record<string, string> = {
    not_issued: c.not_issued,
    ready_to_issue: c.ready_to_issue,
    processing: c.processing,
    issued: c.issued,
    failed: c.failed,
    adjusted: c.adjusted,
    replaced: c.replaced,
  };
  return map[status] || status;
}

export function financeTime(date: Date | null | undefined, locale: string) {
  if (!date) return "—";
  const tag = { vi: "vi-VN", en: "en-GB", ru: "ru-RU", ko: "ko-KR", zh: "zh-CN" }[locale] || "en-GB";
  return new Intl.DateTimeFormat(tag, {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function parseVietnamTime(value: string): Date | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return new Date(NaN);
  return new Date(`${value}:00+07:00`);
}
