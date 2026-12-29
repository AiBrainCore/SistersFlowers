/** Planned studio collections. Waiting for money is not a received payment. */

export type StudioPayPurpose = "deposit" | "balance" | "full";

export type PlannedStudioPayment = {
  purpose: StudioPayPurpose;
  amount: number;
};

export function studioDepositReceived(input: {
  depositRequired: number;
  depositAmount: number;
  paymentStatus: string;
}) {
  const required = Math.max(0, Math.round(input.depositRequired || 0));
  if (required <= 0) return true;
  if (input.paymentStatus === "paid") return true;
  return Math.max(0, Math.round(input.depositAmount || 0)) >= required;
}

export function studioCollectedAmount(input: {
  paymentStatus: string;
  depositAmount: number;
  deliveryTotal: number;
  payments?: Array<{ amount: number; kind?: string | null; status?: string | null }>;
}) {
  if (input.paymentStatus === "paid") {
    return Math.max(0, Math.round(input.deliveryTotal || 0));
  }
  const fromRows = (input.payments || [])
    .filter(
      (row) =>
        (row.status || "confirmed") === "confirmed" &&
        !(input.paymentStatus === "cod" && row.kind === "cod"),
    )
    .reduce((sum, row) => sum + Math.max(0, Math.round(row.amount || 0)), 0);
  if (fromRows > 0) return fromRows;
  if (input.paymentStatus === "deposit") {
    return Math.max(0, Math.round(input.depositAmount || 0));
  }
  return 0;
}

export function studioRemainAmount(input: {
  deliveryTotal: number;
  paymentStatus: string;
  depositAmount: number;
  payments?: Array<{ amount: number; kind?: string | null; status?: string | null }>;
}) {
  if (input.paymentStatus === "paid" || input.paymentStatus === "cod") {
    return input.paymentStatus === "paid"
      ? 0
      : Math.max(
          0,
          Math.round(input.deliveryTotal || 0) -
            studioCollectedAmount(input),
        );
  }
  return Math.max(
    0,
    Math.round(input.deliveryTotal || 0) - studioCollectedAmount(input),
  );
}

/**
 * Deposit 0 means no deposit is required, so one full-amount QR is enough.
 * A required deposit that is still unpaid gets its own QR, plus a balance QR
 * when something remains after that deposit.
 */
export function planStudioPayments(input: {
  deliveryTotal: number;
  depositRequired: number;
  depositReceived: number;
  paymentStatus: string;
  balanceMethod?: string | null;
}): PlannedStudioPayment[] {
  const total = Math.max(0, Math.round(input.deliveryTotal || 0));
  const required = Math.min(
    total,
    Math.max(0, Math.round(input.depositRequired || 0)),
  );
  const received = Math.max(0, Math.round(input.depositReceived || 0));
  if (total <= 0 || input.paymentStatus === "paid" || input.paymentStatus === "cod") {
    return [];
  }

  const planned: PlannedStudioPayment[] = [];
  if (required > 0 && received < required) {
    planned.push({ purpose: required >= total ? "full" : "deposit", amount: required });
  }

  const remain = Math.max(0, total - Math.max(received, required > 0 && received < required ? 0 : received));
  const balanceDue =
    required > 0 && received < required
      ? Math.max(0, total - required)
      : Math.max(0, total - received);

  if (required <= 0 && received <= 0) {
    return [{ purpose: "full", amount: total }];
  }
  if (balanceDue > 0 && (input.balanceMethod || "vietqr") === "vietqr") {
    planned.push({
      purpose: required > 0 ? "balance" : "full",
      amount: balanceDue,
    });
  }
  void remain;
  return planned;
}

export function studioPaymentReference(input: {
  saleCode?: string | null;
  orderReference: string;
  purpose: StudioPayPurpose;
  revision?: number;
}) {
  const base = (input.saleCode || input.orderReference)
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase();
  const letter =
    input.purpose === "deposit" ? "D" : input.purpose === "balance" ? "B" : "F";
  const revision = Math.max(1, Math.round(input.revision || 1));
  const suffix = revision > 1 ? `${letter}${revision}` : letter;
  return `${base}${suffix}`.slice(0, 25);
}

export function depositAllowsProduction(input: {
  source: string;
  paymentStatus: string;
  depositRequired: number;
  depositAmount: number;
}) {
  if (input.paymentStatus === "cod" || input.paymentStatus === "paid") return true;
  if (input.paymentStatus === "deposit") {
    return studioDepositReceived(input);
  }
  if (input.source === "studio" && Math.max(0, input.depositRequired || 0) <= 0) {
    return true;
  }
  return false;
}
