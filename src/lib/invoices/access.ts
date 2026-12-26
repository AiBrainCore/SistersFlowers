import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  orderMatchesCityScope,
  orderWhereForCityScope,
  type CityScope,
  type StaffRole,
} from "@/lib/staff-roles";

export type FinanceStaff = {
  id: string;
  role: StaffRole;
  cityScope: CityScope;
  email?: string;
  name?: string;
};

export function canViewFinance(role: StaffRole) {
  return role === "owner" || role === "manager" || role === "accountant";
}

export function canEditBilling(role: StaffRole) {
  return role === "owner" || role === "manager";
}

export async function financeScope(staff: FinanceStaff) {
  if (!canViewFinance(staff.role)) {
    return {
      sellers: [],
      where: { id: { in: [] } } as Prisma.OrderWhereInput,
    };
  }
  const network = staff.cityScope === "both";
  const sellers = await prisma.seller.findMany({
    where: network
      ? {}
      : { branches: { some: { city: { slug: staff.cityScope } } } },
    orderBy: { legalNameVi: "asc" },
  });
  if (network) {
    return { sellers, where: {} as Prisma.OrderWhereInput };
  }
  const sellerIds = sellers.map((s) => s.id);
  const sellerFilter: Prisma.OrderWhereInput[] = [{ sellerId: { in: sellerIds } }];
  // Managers may see unresolved historical orders in their own city; accountants may not.
  if (staff.role === "manager" || staff.role === "owner") {
    sellerFilter.push({ sellerId: null });
  }
  const where: Prisma.OrderWhereInput = {
    AND: [orderWhereForCityScope(staff.cityScope), { OR: sellerFilter }],
  };
  return { sellers, where };
}

export async function findFinanceOrder(staff: FinanceStaff, orderId: string) {
  const scope = await financeScope(staff);
  const order = await prisma.order.findFirst({
    where: { AND: [{ id: orderId }, scope.where] },
    include: { branch: { include: { city: true } } },
  });
  if (!order || !orderMatchesCityScope(staff.cityScope, order)) return null;
  return order;
}
