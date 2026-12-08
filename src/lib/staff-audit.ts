import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { StaffSession } from "@/lib/admin-auth";

export type StaffAuditInput = {
  staff?: StaffSession | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  meta?: Prisma.InputJsonValue | null;
};

/** Fire-and-forget safe: never throws to callers. */
export async function writeStaffAudit(input: StaffAuditInput) {
  try {
    await prisma.staffAuditLog.create({
      data: {
        staffId: input.staff?.id || null,
        staffEmail: input.staff?.email || null,
        staffName: input.staff?.name || null,
        role: input.staff?.role || null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId || null,
        summary: input.summary.slice(0, 500),
        meta: input.meta ?? undefined,
      },
    });
  } catch (error) {
    console.error("[staff-audit]", error);
  }
}

export async function listOrderAudit(orderId: string, take = 40) {
  return prisma.staffAuditLog.findMany({
    where: { entityType: "order", entityId: orderId },
    orderBy: { createdAt: "desc" },
    take,
  });
}
