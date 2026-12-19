"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/admin-auth";
import { slugify } from "@/lib/products";
import {
  asLocalized,
  emptyLocalized,
  isWorkshopStatus,
  type LocalizedString,
} from "@/lib/workshops/types";
import { uploadWorkshopFile } from "@/lib/workshops/upload";

async function requireAdmin() {
  await requireStaff({ minRole: "manager" });
}

function locFromForm(formData: FormData, prefix: string): LocalizedString {
  const out = emptyLocalized();
  for (const lang of ["en", "vi", "ru", "ko"] as const) {
    out[lang] = String(formData.get(`${prefix}_${lang}`) || "");
  }
  return out;
}

function parseSessions(raw: string) {
  try {
    const parsed = JSON.parse(raw || "[]") as Array<{
      id?: string;
      sessionDate?: string;
      startTime?: string | null;
      capacity?: number;
      sortOrder?: number;
      label_en?: string;
      label_vi?: string;
    }>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row, index) => {
        const dateStr = String(row.sessionDate || "").trim();
        if (!dateStr) return null;
        const sessionDate = new Date(`${dateStr}T12:00:00.000Z`);
        if (Number.isNaN(sessionDate.getTime())) return null;
        const start = String(row.startTime || "").trim();
        return {
          id: row.id || undefined,
          sessionDate,
          startTime: start || null,
          capacity: Math.max(1, Number(row.capacity) || 20),
          sortOrder: Number.isFinite(row.sortOrder) ? Number(row.sortOrder) : index,
          label: {
            en: String(row.label_en || ""),
            vi: String(row.label_vi || ""),
            ru: "",
            ko: "",
          },
        };
      })
      .filter(Boolean) as Array<{
      id?: string;
      sessionDate: Date;
      startTime: string | null;
      capacity: number;
      sortOrder: number;
      label: LocalizedString;
    }>;
  } catch {
    return [];
  }
}

function parsePackages(raw: string) {
  try {
    const parsed = JSON.parse(raw || "[]") as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row, index) => {
        const slug = String(row.slug || "").trim() || `pkg-${index + 1}`;
        const priceRaw = row.priceVnd;
        const priceVnd =
          priceRaw === null || priceRaw === "" || priceRaw === undefined
            ? null
            : Math.round(Number(priceRaw));
        const priceConfirmed = Boolean(row.priceConfirmed) && priceVnd != null;
        return {
          id: typeof row.id === "string" ? row.id : undefined,
          slug: slugify(slug) || `pkg-${index + 1}`,
          name: {
            en: String(row.name_en || ""),
            vi: String(row.name_vi || ""),
            ru: String(row.name_ru || ""),
            ko: String(row.name_ko || ""),
          },
          description: {
            en: String(row.description_en || ""),
            vi: String(row.description_vi || ""),
            ru: "",
            ko: "",
          },
          priceVnd: Number.isFinite(priceVnd as number) ? priceVnd : null,
          priceConfirmed,
          adultsDefault: Math.max(0, Number(row.adultsDefault) || 0),
          childrenDefault: Math.max(0, Number(row.childrenDefault) || 0),
          treesIncluded: Math.max(0, Number(row.treesIncluded) || 0),
          drinksIncluded: Math.max(0, Number(row.drinksIncluded) || 0),
          snacksIncluded: Math.max(0, Number(row.snacksIncluded) || 0),
          certificatesCount: Math.max(0, Number(row.certificatesCount) || 0),
          childAgeMax:
            row.childAgeMax === "" || row.childAgeMax == null
              ? null
              : Number(row.childAgeMax),
          active: row.active !== false,
          sortOrder: Number.isFinite(Number(row.sortOrder))
            ? Number(row.sortOrder)
            : index,
        };
      })
      .filter((p) => p.name.en || p.name.vi);
  } catch {
    return [];
  }
}

function parsePartners(raw: string) {
  try {
    const parsed = JSON.parse(raw || "[]") as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row, index) => ({
        name: String(row.name || "").trim(),
        url: String(row.url || "").trim(),
        logoUrl: String(row.logoUrl || "").trim(),
        sortOrder: index,
      }))
      .filter((p) => p.name);
  } catch {
    return [];
  }
}

export async function saveWorkshopAction(formData: FormData) {
  await requireAdmin();

  const id = String(formData.get("id") || "");
  const title = locFromForm(formData, "title");
  let slug =
    String(formData.get("slug") || "").trim() ||
    slugify(title.en || title.vi || "workshop");
  slug = slugify(slug) || `workshop-${Date.now().toString(36)}`;

  const statusRaw = String(formData.get("status") || "draft");
  const status = isWorkshopStatus(statusRaw) ? statusRaw : "draft";
  const accentColor = String(formData.get("accentColor") || "#C24712").trim();
  const organizerName =
    String(formData.get("organizerName") || "Sisters Flowers").trim() ||
    "Sisters Flowers";
  const citySlug = String(formData.get("citySlug") || "danang").trim();
  const venueName = String(formData.get("venueName") || "").trim();
  const venueAddress = String(formData.get("venueAddress") || "").trim();
  const venueAddressConfirmed = formData.get("venueAddressConfirmed") === "on";
  const mapsUrl = String(formData.get("mapsUrl") || "").trim();
  const sortOrder = Number(formData.get("sortOrder") || 0);
  const certificateEnabled = formData.get("certificateEnabled") === "on";

  const clearCover = formData.get("clearCover") === "1";
  let coverImage = clearCover
    ? null
    : String(formData.get("existingCover") || "") || null;
  const coverFile = formData.get("cover") as File | null;
  if (coverFile && coverFile.size > 0) {
    coverImage = await uploadWorkshopFile({
      bytes: Buffer.from(await coverFile.arrayBuffer()),
      filenameHint: coverFile.name,
      workshopSlug: slug,
      kind: "cover",
      mime: coverFile.type,
    });
  }

  const sessions = parseSessions(String(formData.get("sessionsJson") || "[]"));
  const packages = parsePackages(String(formData.get("packagesJson") || "[]"));
  const partners = parsePartners(String(formData.get("partnersJson") || "[]"));

  const pendingFlags = {
    venueAddress: !venueAddressConfirmed,
    sessionTimes: sessions.some((s) => !s.startTime),
    certificate: certificateEnabled === false,
  };

  const data = {
    slug,
    status,
    accentColor: accentColor || "#C24712",
    organizerName,
    citySlug,
    venueName,
    venueAddress,
    venueAddressConfirmed,
    mapsUrl,
    coverImage,
    coverAlt: locFromForm(formData, "coverAlt"),
    title,
    excerpt: locFromForm(formData, "excerpt"),
    description: locFromForm(formData, "description"),
    program: locFromForm(formData, "program"),
    whatYouGet: locFromForm(formData, "whatYouGet"),
    terms: locFromForm(formData, "terms"),
    cancelPolicy: locFromForm(formData, "cancelPolicy"),
    paymentNotes: locFromForm(formData, "paymentNotes"),
    afterNotes: locFromForm(formData, "afterNotes"),
    certificateEnabled,
    certificateName: locFromForm(formData, "certificateName"),
    certificateDesc: locFromForm(formData, "certificateDesc"),
    pendingFlags,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    publishedAt:
      status === "draft" || status === "hidden"
        ? null
        : new Date(),
  };

  let workshopId = id;
  let previousWorkshopSlug: string | null = null;
  let previousWorkshopStatus: string | null = null;

  if (id) {
    const current = await prisma.workshop.findUnique({ where: { id } });
    if (!current) redirect("/admin/workshops");
    previousWorkshopSlug = current.slug;
    previousWorkshopStatus = current.status;

    if (slug !== current.slug) {
      const clash = await prisma.workshop.findUnique({ where: { slug } });
      if (clash && clash.id !== id) {
        slug = `${slug}-${Date.now().toString(36)}`;
        data.slug = slug;
      }
      // Preserve printed QR / old links
      await prisma.workshopSlugRedirect.upsert({
        where: { fromSlug: current.slug },
        create: { fromSlug: current.slug, workshopId: id },
        update: { workshopId: id },
      });
    }

    await prisma.workshop.update({ where: { id }, data });

    // Replace child rows (sessions keep ids when provided to preserve registrations)
    const existingSessions = await prisma.workshopSession.findMany({
      where: { workshopId: id },
      select: { id: true },
    });
    const keepSessionIds = new Set(
      sessions.map((s) => s.id).filter(Boolean) as string[],
    );
    for (const row of existingSessions) {
      if (!keepSessionIds.has(row.id)) {
        const regs = await prisma.workshopRegistration.count({
          where: { sessionId: row.id },
        });
        if (regs === 0) {
          await prisma.workshopSession.delete({ where: { id: row.id } });
        }
      }
    }
    for (const session of sessions) {
      if (session.id && keepSessionIds.has(session.id)) {
        await prisma.workshopSession.update({
          where: { id: session.id },
          data: {
            sessionDate: session.sessionDate,
            startTime: session.startTime,
            capacity: session.capacity,
            sortOrder: session.sortOrder,
            label: session.label,
          },
        });
      } else {
        await prisma.workshopSession.create({
          data: {
            workshopId: id,
            sessionDate: session.sessionDate,
            startTime: session.startTime,
            capacity: session.capacity,
            sortOrder: session.sortOrder,
            label: session.label,
          },
        });
      }
    }

    await prisma.workshopPackage.deleteMany({
      where: {
        workshopId: id,
        registrations: { none: {} },
      },
    });
    for (const pkg of packages) {
      if (pkg.id) {
        const exists = await prisma.workshopPackage.findUnique({
          where: { id: pkg.id },
        });
        if (exists) {
          await prisma.workshopPackage.update({
            where: { id: pkg.id },
            data: {
              slug: pkg.slug,
              name: pkg.name,
              description: pkg.description,
              priceVnd: pkg.priceVnd,
              priceConfirmed: pkg.priceConfirmed,
              adultsDefault: pkg.adultsDefault,
              childrenDefault: pkg.childrenDefault,
              treesIncluded: pkg.treesIncluded,
              drinksIncluded: pkg.drinksIncluded,
              snacksIncluded: pkg.snacksIncluded,
              certificatesCount: pkg.certificatesCount,
              childAgeMax: pkg.childAgeMax,
              active: pkg.active,
              sortOrder: pkg.sortOrder,
            },
          });
          continue;
        }
      }
      await prisma.workshopPackage.create({
        data: {
          workshopId: id,
          slug: pkg.slug,
          name: pkg.name,
          description: pkg.description,
          priceVnd: pkg.priceVnd,
          priceConfirmed: pkg.priceConfirmed,
          adultsDefault: pkg.adultsDefault,
          childrenDefault: pkg.childrenDefault,
          treesIncluded: pkg.treesIncluded,
          drinksIncluded: pkg.drinksIncluded,
          snacksIncluded: pkg.snacksIncluded,
          certificatesCount: pkg.certificatesCount,
          childAgeMax: pkg.childAgeMax,
          active: pkg.active,
          sortOrder: pkg.sortOrder,
        },
      });
    }

    await prisma.workshopPartner.deleteMany({ where: { workshopId: id } });
    if (partners.length) {
      await prisma.workshopPartner.createMany({
        data: partners.map((p) => ({ ...p, workshopId: id })),
      });
    }
  } else {
    const created = await prisma.workshop.create({
      data: {
        ...data,
        sessions: {
          create: sessions.map((s) => ({
            sessionDate: s.sessionDate,
            startTime: s.startTime,
            capacity: s.capacity,
            sortOrder: s.sortOrder,
            label: s.label,
          })),
        },
        packages: {
          create: packages.map((p) => ({
            slug: p.slug,
            name: p.name,
            description: p.description,
            priceVnd: p.priceVnd,
            priceConfirmed: p.priceConfirmed,
            adultsDefault: p.adultsDefault,
            childrenDefault: p.childrenDefault,
            treesIncluded: p.treesIncluded,
            drinksIncluded: p.drinksIncluded,
            snacksIncluded: p.snacksIncluded,
            certificatesCount: p.certificatesCount,
            childAgeMax: p.childAgeMax,
            active: p.active,
            sortOrder: p.sortOrder,
          })),
        },
        partners: {
          create: partners,
        },
      },
    });
    workshopId = created.id;
  }

  // Optional gallery / booklet uploads
  const gallery = formData.getAll("gallery");
  for (const file of gallery) {
    if (!(file instanceof File) || file.size <= 0) continue;
    const url = await uploadWorkshopFile({
      bytes: Buffer.from(await file.arrayBuffer()),
      filenameHint: file.name,
      workshopSlug: slug,
      kind: file.type.includes("pdf") ? "booklet" : "gallery",
      mime: file.type,
    });
    await prisma.workshopMedia.create({
      data: {
        workshopId,
        kind: file.type.includes("pdf") ? "booklet" : "image",
        url,
        alt: asLocalized({ en: file.name, vi: file.name }),
        sortOrder: 100,
      },
    });
  }

  revalidatePath("/admin/workshops");
  revalidatePath(`/admin/workshops/${workshopId}`);
  revalidatePath("/en/workshops");
  revalidatePath("/vi/workshops");
  revalidatePath(`/en/workshops/${slug}`);
  revalidatePath(`/vi/workshops/${slug}`);
  {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { workshopChangeUrls } = await import("@/lib/indexnow/events");
    await scheduleIndexNow(
      workshopChangeUrls({
        kind: "save",
        slug,
        previousSlug: previousWorkshopSlug,
        status,
        previousStatus: previousWorkshopStatus,
      }),
      "workshop.save",
    );
  }
  redirect(`/admin/workshops/${workshopId}?saved=1`);
}

export async function deleteWorkshopAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  if (!id) redirect("/admin/workshops");
  const existingWorkshop = await prisma.workshop.findUnique({
    where: { id },
    select: { slug: true, status: true },
  });
  const regs = await prisma.workshopRegistration.count({
    where: { workshopId: id },
  });
  if (regs > 0) {
    await prisma.workshop.update({
      where: { id },
      data: { status: "archived" },
    });
  } else {
    await prisma.workshop.delete({ where: { id } });
  }
  if (existingWorkshop?.slug) {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    const { workshopChangeUrls } = await import("@/lib/indexnow/events");
    await scheduleIndexNow(
      workshopChangeUrls({
        kind: "delete",
        slug: existingWorkshop.slug,
        status: existingWorkshop.status,
        previousStatus: existingWorkshop.status,
      }),
      "workshop.delete",
    );
  }
  revalidatePath("/admin/workshops");
  redirect("/admin/workshops");
}

export async function deleteWorkshopMediaAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  const workshopId = String(formData.get("workshopId") || "");
  if (id) await prisma.workshopMedia.delete({ where: { id } }).catch(() => null);
  revalidatePath(`/admin/workshops/${workshopId}`);
  redirect(`/admin/workshops/${workshopId}`);
}
