import { prisma } from "@/lib/db";
import {
  ARCHIVE_WORKSHOP_STATUSES,
  isPublicWorkshopStatus,
  UPCOMING_WORKSHOP_STATUSES,
  type WorkshopStatus,
} from "@/lib/workshops/types";

const workshopInclude = {
  partners: { orderBy: { sortOrder: "asc" as const } },
  media: { orderBy: { sortOrder: "asc" as const } },
  sessions: {
    orderBy: [
      { sessionDate: "asc" as const },
      { sortOrder: "asc" as const },
    ],
  },
  packages: { orderBy: { sortOrder: "asc" as const } },
  redirects: true,
};

export type WorkshopFull = Awaited<ReturnType<typeof getWorkshopById>>;

export async function listAllWorkshops() {
  return prisma.workshop.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: {
      sessions: { orderBy: { sessionDate: "asc" }, take: 4 },
      packages: { where: { active: true }, orderBy: { sortOrder: "asc" }, take: 6 },
      _count: { select: { registrations: true } },
    },
  });
}

export async function getWorkshopById(id: string) {
  return prisma.workshop.findUnique({
    where: { id },
    include: workshopInclude,
  });
}

export async function getWorkshopBySlug(slug: string) {
  const direct = await prisma.workshop.findUnique({
    where: { slug },
    include: workshopInclude,
  });
  if (direct) return { workshop: direct, redirectedFrom: null as string | null };

  const redirect = await prisma.workshopSlugRedirect.findUnique({
    where: { fromSlug: slug },
  });
  if (!redirect) return null;
  const via = await prisma.workshop.findUnique({
    where: { id: redirect.workshopId },
    include: workshopInclude,
  });
  if (!via) return null;
  return { workshop: via, redirectedFrom: slug };
}

export async function listPublicUpcomingWorkshops() {
  return prisma.workshop.findMany({
    where: { status: { in: [...UPCOMING_WORKSHOP_STATUSES] } },
    orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
    include: {
      partners: { orderBy: { sortOrder: "asc" }, take: 3 },
      sessions: { orderBy: { sessionDate: "asc" } },
      packages: {
        where: { active: true, priceConfirmed: true, priceVnd: { not: null } },
        orderBy: { sortOrder: "asc" },
        take: 1,
      },
    },
  });
}

export async function listPublicArchiveWorkshops() {
  return prisma.workshop.findMany({
    where: { status: { in: [...ARCHIVE_WORKSHOP_STATUSES] } },
    orderBy: [{ publishedAt: "desc" }, { sortOrder: "asc" }],
    include: {
      partners: { orderBy: { sortOrder: "asc" }, take: 3 },
      sessions: { orderBy: { sessionDate: "desc" }, take: 2 },
    },
  });
}

export function assertPublicWorkshop(status: string) {
  return isPublicWorkshopStatus(status);
}

export async function listRegistrationsForWorkshop(workshopId: string) {
  return prisma.workshopRegistration.findMany({
    where: { workshopId },
    orderBy: { createdAt: "desc" },
    include: {
      session: true,
      package: true,
    },
  });
}

export async function expireStaleHolds(sessionId?: string) {
  const now = new Date();
  return prisma.workshopRegistration.updateMany({
    where: {
      status: { in: ["held", "pending_payment"] },
      holdExpiresAt: { lt: now },
      ...(sessionId ? { sessionId } : {}),
    },
    data: {
      status: "expired",
      paymentStatus: "expired",
    },
  });
}

export async function sessionSeatsUsed(sessionId: string) {
  await expireStaleHolds(sessionId);
  const now = new Date();
  const rows = await prisma.workshopRegistration.findMany({
    where: {
      sessionId,
      OR: [
        { status: "confirmed" },
        {
          status: { in: ["held", "pending_payment"] },
          holdExpiresAt: { gt: now },
        },
      ],
    },
    select: { seats: true },
  });
  return rows.reduce((sum, row) => sum + row.seats, 0);
}

export async function sessionAvailability(sessionId: string) {
  const session = await prisma.workshopSession.findUnique({
    where: { id: sessionId },
  });
  if (!session) return null;
  const used = await sessionSeatsUsed(sessionId);
  return {
    capacity: session.capacity,
    used,
    remaining: Math.max(0, session.capacity - used),
  };
}

export function statusLabelKey(status: WorkshopStatus) {
  return status;
}
