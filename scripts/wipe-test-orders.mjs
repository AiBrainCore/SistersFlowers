#!/usr/bin/env node
/**
 * Wipe shop/studio/workshop orders (cascades payments / items / history).
 * Deleting all orders also resets studio sale-code sequences (DN-YYMMDD-001…).
 * Shop references (SF-…) are random stamps, not a counter.
 *
 * Carts are browser localStorage only — clear DevTools key `sf-cart-v3`.
 *
 *   node --env-file=.env.local scripts/wipe-test-orders.mjs
 *   WIPE_ORDERS_APPLY=1 WIPE_CUSTOMERS=1 node --env-file=.env.local scripts/wipe-test-orders.mjs
 */
import { PrismaClient } from "@prisma/client";

const APPLY = process.env.WIPE_ORDERS_APPLY === "1";
const WIPE_CUSTOMERS = process.env.WIPE_CUSTOMERS === "1";
const BEFORE = (process.env.WIPE_BEFORE || "").trim();

function orderWhere() {
  if (!BEFORE) return {};
  const d = new Date(BEFORE);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid WIPE_BEFORE: ${BEFORE}`);
  }
  return { createdAt: { lt: d } };
}

async function main() {
  const prisma = new PrismaClient();
  const where = orderWhere();

  const total = await prisma.order.count({ where });
  const bySource = await prisma.order.groupBy({
    by: ["source"],
    where,
    _count: { _all: true },
  });
  const sample = await prisma.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      reference: true,
      saleCode: true,
      source: true,
      locale: true,
      customerName: true,
      email: true,
      status: true,
      paymentStatus: true,
      createdAt: true,
    },
  });

  console.log(
    `Orders matched: ${total}` +
      (BEFORE ? ` (created before ${BEFORE})` : " (all)") +
      ` apply=${APPLY}`,
  );
  for (const row of bySource) {
    console.log(`  source=${row.source || "(empty)"} count=${row._count._all}`);
  }
  if (sample.length) {
    console.log("Newest samples:");
    for (const o of sample) {
      console.log(
        `  ${o.createdAt.toISOString()} ${o.source} ${o.locale} ${o.reference}` +
          `${o.saleCode ? `/${o.saleCode}` : ""} ${o.paymentStatus}/${o.status} ` +
          `${o.customerName}${o.email ? ` <${o.email}>` : ""}`,
      );
    }
  }

  if (!APPLY) {
    console.log(
      "Dry-run only. To delete + reset sale-code sequences:\n" +
        "  WIPE_ORDERS_APPLY=1 WIPE_CUSTOMERS=1 node --env-file=.env.local scripts/wipe-test-orders.mjs",
    );
    await prisma.$disconnect();
    return;
  }

  if (total === 0) {
    console.log("Nothing to delete. Sale codes already start from empty set.");
    await prisma.$disconnect();
    return;
  }

  let deleted;
  try {
    deleted = await prisma.order.deleteMany({ where });
  } catch (error) {
    if (error instanceof Error && /order_financial_history|Foreign key constraint/i.test(error.message)) {
      console.error("No orders were deleted: at least one order has financial or handover history.");
      process.exitCode = 1;
      return;
    }
    throw error;
  }
  console.log(`Deleted orders: ${deleted.count}`);

  if (WIPE_CUSTOMERS) {
    const orphanCustomers = await prisma.customer.findMany({
      where: { orders: { none: {} } },
      select: { id: true },
    });
    if (orphanCustomers.length) {
      const cDel = await prisma.customer.deleteMany({
        where: { id: { in: orphanCustomers.map((c) => c.id) } },
      });
      console.log(`Deleted orphan customers: ${cDel.count}`);
    } else {
      console.log("No orphan customers to delete.");
    }
  }

  const left = await prisma.order.count();
  console.log(`Orders remaining in DB: ${left}`);
  console.log(
    "Studio sale codes (DN-/DL-…) will restart at 001 for each new day prefix.",
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
