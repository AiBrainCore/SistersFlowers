import { prisma } from "@/lib/db";
import { orderMatchesCityScope, type CityScope } from "@/lib/staff-roles";
import { loadOrderBill, type OrderBill } from "@/lib/payments/order-bill";

export async function loadOrderBillForStaff(
  orderId: string,
  cityScope: CityScope,
): Promise<OrderBill | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      zone: true,
      trackingToken: true,
      branch: { select: { city: { select: { slug: true } } } },
    },
  });
  if (!order || !orderMatchesCityScope(cityScope, order)) return null;
  if (!order.trackingToken) {
    const token = crypto.randomUUID().replace(/-/g, "");
    await prisma.order.update({
      where: { id: order.id },
      data: { trackingToken: token },
    });
  }
  return loadOrderBill(orderId);
}
