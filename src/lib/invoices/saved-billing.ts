import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { billingKey, parseBilling, type BillingDetails } from "./billing";
import { financeScope, type FinanceStaff } from "./access";

export type SavedBilling = { id: string; billing: BillingDetails };

function collect(rows: Array<{ id: string; billingDetails: Prisma.JsonValue }>, limit: number) {
  const seen = new Set<string>();
  const result: SavedBilling[] = [];
  for (const row of rows) {
    const parsed = parseBilling(row.billingDetails);
    if (!parsed.ok || parsed.value.type === "retail") continue;
    const billing = { ...parsed.value, revision: 0, payerName: "" };
    const key = billingKey(billing);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ id: row.id, billing });
    if (result.length >= limit) break;
  }
  return result;
}

/** Only details that this authenticated customer entered while signed in.
 * Orders can be linked by phone or email, so customerId alone is not proof. */
export async function savedBillingForCustomer(customerId: string) {
  const rows = await prisma.order.findMany({
    where: {
      customerId,
      source: "shop",
      billingDetails: { path: ["enteredByCustomerId"], equals: customerId },
    },
    select: { id: true, billingDetails: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return collect(rows, 10);
}

/** Business customers previously used within the staff member's finance scope. */
export async function savedBusinessBillingForStaff(staff: FinanceStaff) {
  const scope = await financeScope(staff);
  const rows = await prisma.order.findMany({
    where: {
      AND: [
        scope.where,
        { billingDetails: { path: ["type"], equals: "business" } },
      ],
    },
    select: { id: true, billingDetails: true },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return collect(rows, 100);
}
