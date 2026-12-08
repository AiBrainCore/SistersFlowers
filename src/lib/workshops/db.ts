import { prisma } from "@/lib/db";
import {
  ARCHIVE_WORKSHOP_STATUSES,
  isPublicWorkshopStatus,
  UPCOMING_WORKSHOP_STATUSES,
  vietnamTodaySessionCutoff,
  type WorkshopStatus,
} from "@/lib/workshops/types";

/**
 * Persist status=past for open/sold_out/closed workshops whose last session
 * day is already before today (Asia/Ho_Chi_Minh). Safe to call on public reads.
 */
export async function markChronologicallyPastWorkshops() {
  const cutoff = vietnamTodaySessionCutoff();
  const candidates = await prisma.workshop.findMany({
    where: {
      status: { in: [...UPCOMING_WORKSHOP_STATUSES] },
      sessions: { some: {} },
      NOT: {
        sessions: {
          some: { sessionDate: { gte: cutoff } },
        },
      },
    },
    select: { id: true },
  });
  if (!candidates.length) return 0;
  const result = await prisma.workshop.updateMany({
    where: { id: { in: candidates.map((row) => row.id) } },
    data: { status: "past" },
  });
  return result.count;
}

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
  await markChronologicallyPastWorkshops();
  const cutoff = vietnamTodaySessionCutoff();
  const rows = await prisma.workshop.findMany({
    where: {
      status: { in: [...UPCOMING_WORKSHOP_STATUSES] },
      OR: [
        // Still has a session today or later
        { sessions: { some: { sessionDate: { gte: cutoff } } } },
        // No sessions yet — keep in upcoming until staff archive
        { sessions: { none: {} } },
      ],
    },
    orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
    include: {
      partners: { orderBy: { sortOrder: "asc" }, take: 3 },
      sessions: {
        where: { sessionDate: { gte: cutoff } },
        orderBy: { sessionDate: "asc" },
      },
      packages: {
        where: { active: true, priceConfirmed: true, priceVnd: { not: null } },
        orderBy: { sortOrder: "asc" },
        take: 1,
      },
    },
  });
  return rows;
}

export async function listPublicArchiveWorkshops() {
  await markChronologicallyPastWorkshops();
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
