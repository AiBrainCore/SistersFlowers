import { prisma } from "@/lib/db";

/**
 * Buyer identity for analytics (registered + guest).
 * Guests are Customer rows with provider "guest" — not Supabase Auth users.
 */

export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits || digits === "0") return null;
  // Vietnam local 0xxxxxxxxx → 84xxxxxxxxx
  if (digits.startsWith("0") && digits.length >= 9) {
    digits = `84${digits.slice(1)}`;
  }
  if (digits.length < 8) return null;
  return digits;
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  const email = (raw || "").trim().toLowerCase();
  if (!email || !email.includes("@")) return null;
  return email;
}

export async function upsertBuyerCustomer(input: {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  preferredLocale?: string;
  /** Prefer logged-in account when present. */
  knownCustomerId?: string | null;
}): Promise<string | null> {
  const name = (input.name || "").trim() || null;
  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);
  const locale =
    input.preferredLocale && ["vi", "en", "ru", "ko", "zh"].includes(input.preferredLocale)
      ? input.preferredLocale
      : "vi";

  if (!phone && !email && !input.knownCustomerId) return null;

  if (input.knownCustomerId) {
    const existing = await prisma.customer.findUnique({
      where: { id: input.knownCustomerId },
    });
    // Orders retain their own contact details. Preserve the saved customer profile.
    if (existing) return existing.id;
  }

  let match =
    (phone
      ? await prisma.customer.findFirst({
          where: { phone },
          orderBy: { createdAt: "asc" },
        })
      : null) ||
    (email
      ? await prisma.customer.findFirst({
          where: { email },
          orderBy: { createdAt: "asc" },
        })
      : null);

  // Also match legacy rows that stored local 0… format
  if (!match && phone?.startsWith("84")) {
    const local = `0${phone.slice(2)}`;
    match = await prisma.customer.findFirst({
      where: { phone: local },
      orderBy: { createdAt: "asc" },
    });
  }

  if (match) return match.id;

  const created = await prisma.customer.create({
    data: {
      name,
      phone,
      email,
      // Delivery and pickup addresses belong to the order.
      address: null,
      preferredLocale: locale,
      provider: "guest",
    },
  });
  return created.id;
}

