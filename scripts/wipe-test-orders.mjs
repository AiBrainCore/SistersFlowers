#!/usr/bin/env node
/**
 * Wipe shop/studio orders (and cascaded payments / items / history).
 * Use before a clean go-live checkout test when all existing orders were tests.
 *
 * Carts are browser localStorage only — clear with DevTools or empty the drawer.
 *
 *   node --env-file=.env.local scripts/wipe-test-orders.mjs
 *   WIPE_ORDERS_APPLY=1 node --env-file=.env.local scripts/wipe-test-orders.mjs
 *
 * Optional:
 *   WIPE_CUSTOMERS=1   also delete Customer rows with no remaining orders
 *   WIPE_BEFORE=2026-12-08T00:00:00+07:00   only orders created before this ISO time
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
    take: 15,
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
      "Dry-run only. To delete: WIPE_ORDERS_APPLY=1 node --env-file=.env.local scripts/wipe-test-orders.mjs",
    );
    await prisma.$disconnect();
    return;
  }

  if (total === 0) {
    console.log("Nothing to delete.");
    await prisma.$disconnect();
    return;
  }

  // Children cascade from Order; workshop regs use onDelete: SetNull.
  const deleted = await prisma.order.deleteMany({ where });
  console.log(`Deleted orders: ${deleted.count}`);

  if (WIPE_CUSTOMERS) {
    const orphanCustomers = await prisma.customer.findMany({
      where: { orders: { none: {} } },
      select: { id: true, email: true, name: true },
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
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
