import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { buildCsvPreview, type B2bCsvColumnKey } from "@/lib/b2b/csv";
import { normalizeB2bEmail, isHttpUrl } from "@/lib/b2b/email";
import {
  isB2bSegment,
  isB2bSourceType,
  isB2bStage,
  type B2bSegment,
  type B2bSourceType,
  type B2bStage,
} from "@/lib/b2b/types";

export type B2bContactListFilters = {
  q?: string;
  citySlug?: string;
  segment?: string;
  consentStatus?: string;
  stage?: string;
  page?: number;
  pageSize?: number;
};

export async function listB2bContacts(filters: B2bContactListFilters = {}) {
  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize || 25));
  const where: Prisma.B2bContactWhereInput = {};

  if (filters.citySlug === "__empty") where.citySlug = "";
  else if (filters.citySlug) where.citySlug = filters.citySlug;
  if (filters.segment) where.segment = filters.segment;
  if (filters.consentStatus) where.consentStatus = filters.consentStatus;
  if (filters.stage) where.stage = filters.stage;
  else where.stage = { not: "archived" };

  const q = filters.q?.trim();
  if (q) {
    where.OR = [
      { companyName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { emailNormalized: { contains: q.toLowerCase() } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.b2bContact.count({ where }),
    prisma.b2bContact.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        messages: {
          where: {
            status: { in: ["ACCEPTED", "TESTED", "FAILED", "UNKNOWN", "BLOCKED"] },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true, sentAt: true, status: true },
        },
      },
    }),
  ]);

  return {
    total,
    page,
    pageSize,
    rows: rows.map((r) => ({
      ...r,
      lastMessageAt: r.messages[0]?.sentAt || r.messages[0]?.createdAt || null,
      lastMessageStatus: r.messages[0]?.status || null,
      messages: undefined,
    })),
  };
}

export async function createB2bContact(input: {
  companyName: string;
  email: string;
  contactName?: string;
  department?: string;
  segment?: B2bSegment;
  citySlug?: string;
  sourceType?: B2bSourceType;
  sourceUrl?: string;
  notes?: string;
  firstScreening?: boolean;
  staffId?: string | null;
}) {
  const companyName = input.companyName.trim();
  const emailNormalized = normalizeB2bEmail(input.email);
  if (!companyName) throw new Error("missing_company");
  if (!emailNormalized) throw new Error("invalid_email");
  if (!isHttpUrl(input.sourceUrl)) throw new Error("invalid_source_url");
  const segment =
    input.segment && isB2bSegment(input.segment) ? input.segment : "other";
  const sourceType =
    input.sourceType && isB2bSourceType(input.sourceType)
      ? input.sourceType
      : "manual";

  return prisma.b2bContact.create({
    data: {
      companyName,
      email: input.email.trim(),
      emailNormalized,
      contactName: input.contactName?.trim() || "",
      department: input.department?.trim() || "",
      segment,
      citySlug: input.citySlug?.trim() || "",
      sourceType,
      sourceUrl: input.sourceUrl?.trim() || "",
      notes: input.notes?.trim() || "",
      firstScreening: Boolean(input.firstScreening),
      createdByStaffId: input.staffId || null,
      updatedByStaffId: input.staffId || null,
      consentEvents: {
        create: {
          status: "UNKNOWN",
          channel: "create",
          evidence: "Initial contact — no marketing consent",
          markedByStaffId: input.staffId || null,
        },
      },
    },
  });
}

export async function updateB2bContact(input: {
  id: string;
  companyName?: string;
  email?: string;
  contactName?: string;
  department?: string;
  segment?: B2bSegment;
  citySlug?: string;
  sourceType?: B2bSourceType;
  sourceUrl?: string;
  notes?: string;
  stage?: B2bStage;
  firstScreening?: boolean;
  staffId?: string | null;
}) {
  const existing = await prisma.b2bContact.findUnique({ where: { id: input.id } });
  if (!existing) throw new Error("missing_contact");

  const data: Prisma.B2bContactUpdateInput = {
    updatedByStaffId: input.staffId || null,
  };

  if (input.companyName !== undefined) {
    const companyName = input.companyName.trim();
    if (!companyName) throw new Error("missing_company");
    data.companyName = companyName;
  }
  if (input.email !== undefined) {
    const emailNormalized = normalizeB2bEmail(input.email);
    if (!emailNormalized) throw new Error("invalid_email");
    data.email = input.email.trim();
    data.emailNormalized = emailNormalized;
  }
  if (input.contactName !== undefined) data.contactName = input.contactName.trim();
  if (input.department !== undefined) data.department = input.department.trim();
  if (input.segment !== undefined) {
    if (!isB2bSegment(input.segment)) throw new Error("invalid_segment");
    data.segment = input.segment;
  }
  if (input.citySlug !== undefined) data.citySlug = input.citySlug.trim();
  if (input.sourceType !== undefined) {
    if (!isB2bSourceType(input.sourceType)) throw new Error("invalid_source_type");
    data.sourceType = input.sourceType;
  }
  if (input.sourceUrl !== undefined) {
    if (!isHttpUrl(input.sourceUrl)) throw new Error("invalid_source_url");
    data.sourceUrl = input.sourceUrl.trim();
  }
  if (input.notes !== undefined) data.notes = input.notes;
  if (input.firstScreening !== undefined) data.firstScreening = input.firstScreening;
  if (input.stage !== undefined) {
    if (!isB2bStage(input.stage)) throw new Error("invalid_stage");
    data.stage = input.stage;
    data.archivedAt = input.stage === "archived" ? new Date() : null;
  }

  // Editing must never clear REVOKED consent.
  return prisma.b2bContact.update({
    where: { id: input.id },
    data,
  });
}

export async function previewB2bCsvImport(input: {
  raw: string;
  mapping?: Record<number, B2bCsvColumnKey>;
}) {
  const existing = await prisma.b2bContact.findMany({
    select: { emailNormalized: true },
  });
  const set = new Set(existing.map((e) => e.emailNormalized));
  return buildCsvPreview({
    raw: input.raw,
    existingNormalizedEmails: set,
    mapping: input.mapping,
  });
}

/** Import only preview-valid new rows. Concurrent imports rely on unique emailNormalized. */
export async function commitB2bCsvImport(input: {
  raw: string;
  mapping?: Record<number, B2bCsvColumnKey>;
  defaultCitySlug?: string;
  staffId?: string | null;
}) {
  const preview = await previewB2bCsvImport({
    raw: input.raw,
    mapping: input.mapping,
  });

  let imported = 0;
  let skippedDuplicate = 0;
  const errors: Array<{ line: number; error: string }> = [];

  for (const row of preview.valid) {
    try {
      await prisma.b2bContact.create({
        data: {
          companyName: row.companyName,
          email: row.email,
          emailNormalized: row.emailNormalized!,
          department: row.department,
          segment: row.segment,
          citySlug: input.defaultCitySlug?.trim() || "",
          sourceType: row.sourceType || "csv",
          sourceUrl: row.sourceUrl,
          firstScreening: row.firstScreening,
          createdByStaffId: input.staffId || null,
          updatedByStaffId: input.staffId || null,
          consentEvents: {
            create: {
              status: "UNKNOWN",
              channel: "csv_import",
              evidence: "Import does not grant marketing consent",
              markedByStaffId: input.staffId || null,
            },
          },
        },
      });
      imported += 1;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        skippedDuplicate += 1;
        continue;
      }
      errors.push({
        line: row.line,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    preview,
    imported,
    skippedDuplicate,
    errors,
  };
}
