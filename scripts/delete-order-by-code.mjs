/**
 * Hard-delete one order by saleCode or reference (cascades related rows).
 * Frees the studio sale-code slot so the next create can reuse it.
 *
 *   node --env-file=.env.local scripts/delete-order-by-code.mjs DL-261208-003
 *   DELETE_ORDER_APPLY=1 node --env-file=.env.local scripts/delete-order-by-code.mjs DL-261208-003
 */
import { PrismaClient } from "@prisma/client";

const APPLY = process.env.DELETE_ORDER_APPLY === "1";
const code = (process.argv[2] || process.env.DELETE_ORDER_CODE || "").trim();

if (!code) {
  console.error("Usage: DELETE_ORDER_APPLY=1 node --env-file=.env.local scripts/delete-order-by-code.mjs DL-261208-003");
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const order = await prisma.order.findFirst({
    where: {
      OR: [{ saleCode: code }, { reference: code }],
    },
    select: {
      id: true,
      saleCode: true,
      reference: true,
      source: true,
      customerName: true,
      deliveryTotal: true,
      status: true,
      createdAt: true,
      _count: { select: { items: true, media: true } },
    },
  });

  if (!order) {
    console.error(`No order found for ${code}`);
    process.exit(1);
  }

  console.log(
    `${APPLY ? "DELETE" : "DRY-RUN"} ${order.saleCode || order.reference}` +
      ` (${order.source}) ${order.customerName} ${order.status}` +
      ` total=${order.deliveryTotal} items=${order._count.items}` +
      ` media=${order._count.media} created=${order.createdAt.toISOString()}`,
  );

  if (!APPLY) {
    console.log("Re-run with DELETE_ORDER_APPLY=1 to permanently delete.");
    return;
  }

  const [check] = await prisma.$queryRaw`SELECT sf_order_has_financial_history(${order.id}) AS protected`;
  if (check?.protected) {
    console.error("Order has financial or handover history. Cancel it instead of deleting it.");
    process.exitCode = 1;
    return;
  }
  await prisma.order.delete({ where: { id: order.id } });
  console.log("Deleted. Next studio create for that day/prefix can reuse the number.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
