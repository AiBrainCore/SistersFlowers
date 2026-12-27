export type TaxCategory = "product" | "service" | "delivery" | "partner";
export const TAX_CATEGORIES: TaxCategory[] = ["product", "service", "delivery", "partner"];
export const TAX_TREATMENTS = ["vat", "exempt", "not_subject", "direct"] as const;

export type TaxRule = {
  id: string;
  sellerId: string;
  category: string;
  itemSlug: string;
  treatment: string;
  rateBasisPoints: number | null;
  priceMode: string;
  validFrom: Date;
  validTo: Date | null;
};

export type InvoiceLine = {
  name: string;
  /** Present on invoices prepared with Vietnamese item names. */
  nameLanguage?: "vi";
  nameNeedsReview?: boolean;
  slug: string;
  category: TaxCategory;
  unit: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  /** Amount charged to the customer for this line, in whole VND. */
  amount: number;
  taxRuleId: string | null;
  taxTreatment: string | null;
  rateBasisPoints: number | null;
  priceMode: string | null;
  netAmount: number | null;
  taxAmount: number | null;
};

export function categoryForItem(kind: string, source?: string): TaxCategory {
  if (kind === "partner") return "partner";
  if (kind === "service" || kind === "workshop" || source === "workshop") return "service";
  return "product";
}

export function findTaxRule(
  rules: TaxRule[],
  sellerId: string,
  category: TaxCategory,
  slug: string,
  at: Date,
): { rule: TaxRule | null; conflict: boolean } {
  const active = rules.filter(
    (r) =>
      r.sellerId === sellerId &&
      r.category === category &&
      r.validFrom.getTime() <= at.getTime() &&
      (!r.validTo || at.getTime() < r.validTo.getTime()),
  );
  const specific = active.filter((r) => r.itemSlug && r.itemSlug === slug);
  const matches = specific.length ? specific : active.filter((r) => !r.itemSlug);
  return { rule: matches.length === 1 ? matches[0] : null, conflict: matches.length > 1 };
}

/** VND has no minor unit. Round each line to the nearest whole dong. */
export function calculateTax(amount: number, rule: TaxRule) {
  if (rule.treatment === "exempt" || rule.treatment === "not_subject") {
    return { netAmount: amount, taxAmount: 0, total: amount };
  }
  if (rule.rateBasisPoints === null) {
    throw new Error("tax_rate_missing");
  }
  const rate = rule.rateBasisPoints;
  if (rule.priceMode === "exclusive") {
    const taxAmount = Math.round((amount * rate) / 10000);
    return { netAmount: amount, taxAmount, total: amount + taxAmount };
  }
  if (rule.treatment === "direct") {
    // Direct-method tax is calculated on revenue; the customer price stays unchanged.
    const taxAmount = Math.round((amount * rate) / 10000);
    return { netAmount: amount, taxAmount, total: amount };
  }
  const taxAmount = amount - Math.round((amount * 10000) / (10000 + rate));
  return { netAmount: amount - taxAmount, taxAmount, total: amount };
}

export function buildInvoiceLines(
  order: {
    source: string;
    subtotal: number;
    deliveryFee: number | null;
    deliveryTotal: number;
    items: Array<{
      name: string;
      nameVi?: string | null;
      slug: string;
      kind: string;
      price: number;
      qty: number;
    }>;
  },
  sellerId: string | null,
  rules: TaxRule[],
  at: Date,
) {
  const errors = new Set<string>();
  const base: Array<{
    name: string;
    nameLanguage?: "vi";
    nameNeedsReview?: boolean;
    slug: string;
    category: TaxCategory;
    unit: string;
    quantity: number;
    unitPrice: number;
    discount: number;
  }> = order.items.map((item) => {
    const category = categoryForItem(item.kind, order.source);
    const nameVi = item.nameVi?.trim();
    if (!nameVi) errors.add("vietnamese_name_required");
    return {
      name: nameVi || "",
      ...(nameVi ? { nameLanguage: "vi" as const } : { nameNeedsReview: true }),
      slug: item.slug,
      category,
      unit: category === "service" ? "lần" : "cái",
      quantity: item.qty,
      unitPrice: item.price,
      discount: 0,
    };
  });

  const itemSum = base.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  // Existing orders store the final selling price per item. Preserve any recorded
  // order-level difference only when it is a discount; never invent line values.
  if (itemSum > order.subtotal && itemSum > 0) {
    const discount = itemSum - order.subtotal;
    let allocated = 0;
    let cumulative = 0;
    base.forEach((line) => {
      const gross = line.quantity * line.unitPrice;
      cumulative += gross;
      const target = Math.round((discount * cumulative) / itemSum);
      line.discount = target - allocated;
      allocated = target;
    });
  } else if (itemSum !== order.subtotal) {
    errors.add("amount_mismatch");
  }

  const delivery = Math.max(0, order.deliveryFee || 0);
  if (delivery > 0) {
    base.push({
      name: "Phí giao hàng",
      nameLanguage: "vi",
      slug: "delivery",
      category: "delivery",
      unit: "lần",
      quantity: 1,
      unitPrice: delivery,
      discount: 0,
    });
  }
  if (order.subtotal + delivery !== order.deliveryTotal) errors.add("amount_mismatch");
  if (!base.length || order.deliveryTotal <= 0) errors.add("amount_invalid");

  const lines: InvoiceLine[] = base.map((line) => {
    const amount = line.quantity * line.unitPrice - line.discount;
    if (
      !Number.isSafeInteger(amount) ||
      !Number.isInteger(line.quantity) ||
      line.quantity <= 0 ||
      line.unitPrice < 0 ||
      line.discount < 0 ||
      amount < 0
    ) {
      errors.add("amount_invalid");
    }
    const found = sellerId
      ? findTaxRule(rules, sellerId, line.category, line.slug, at)
      : { rule: null, conflict: false };
    if (found.conflict) errors.add("tax_conflict");
    const rule = found.rule;
    if (!rule) {
      errors.add("tax_unconfigured");
      return {
        ...line,
        amount,
        taxRuleId: null,
        taxTreatment: null,
        rateBasisPoints: null,
        priceMode: null,
        netAmount: null,
        taxAmount: null,
      };
    }
    const tax = calculateTax(amount, rule);
    if (tax.total !== amount) errors.add("tax_changes_price");
    return {
      ...line,
      amount,
      taxRuleId: rule.id,
      taxTreatment: rule.treatment,
      rateBasisPoints: rule.rateBasisPoints,
      priceMode: rule.priceMode,
      netAmount: tax.netAmount,
      taxAmount: tax.taxAmount,
    };
  });

  const taxTotal = lines.every((l) => l.taxAmount !== null)
    ? lines.reduce((sum, l) => sum + (l.taxAmount || 0), 0)
    : null;
  return { lines, taxTotal, errors: [...errors] };
}
