import { prisma } from "@/lib/db";
import { vietnameseWorkshopName } from "@/lib/invoices/item-names";
import {
  createPaymentIntentForOrder,
  makeTrackingToken,
} from "@/lib/payments/intents";
import {
  expireStaleHolds,
  markChronologicallyPastWorkshops,
  sessionSeatsUsed,
} from "@/lib/workshops/db";
import {
  HOLD_MINUTES,
  isSessionChronologicallyPast,
  pickLocalized,
  seatsFor,
} from "@/lib/workshops/types";

function makeReference() {
  const stamp = new Date()
    .toISOString()
    .slice(2, 10)
    .replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `WS-${stamp}-${rand}`;
}

export type RegisterWorkshopInput = {
  workshopId: string;
  sessionId: string;
  packageId: string;
  locale: string;
  customerName: string;
  phone: string;
  email?: string;
  adults: number;
  children: number;
  trees: number;
  drinkChoice?: string;
  allergies?: string;
  photoConsent?: boolean;
  /** Prefer vietqr when configured; otherwise hold without payment. */
  preferPayment?: boolean;
};

export async function registerForWorkshop(input: RegisterWorkshopInput) {
  const adults = Math.max(1, Math.floor(input.adults));
  const children = Math.max(0, Math.floor(input.children));
  const seats = seatsFor(adults, children);
  if (seats < 1) {
    return { ok: false as const, error: "invalid_seats" };
  }
  const trees = Math.max(1, Math.floor(input.trees));

  await markChronologicallyPastWorkshops();

  const workshop = await prisma.workshop.findUnique({
    where: { id: input.workshopId },
  });
  if (!workshop || workshop.status !== "open") {
    return { ok: false as const, error: "registration_closed" };
  }

  const session = await prisma.workshopSession.findFirst({
    where: { id: input.sessionId, workshopId: input.workshopId },
  });
  if (!session) {
    return { ok: false as const, error: "session_not_found" };
  }
  if (isSessionChronologicallyPast(session.sessionDate)) {
    return { ok: false as const, error: "registration_closed" };
  }

  const pkg = await prisma.workshopPackage.findFirst({
    where: {
      id: input.packageId,
      workshopId: input.workshopId,
      active: true,
    },
  });
  if (!pkg) {
    return { ok: false as const, error: "package_not_found" };
  }
  if (!pkg.priceConfirmed || pkg.priceVnd == null || pkg.priceVnd <= 0) {
    return { ok: false as const, error: "price_unconfirmed" };
  }

  await expireStaleHolds(session.id);
  const used = await sessionSeatsUsed(session.id);
  if (used + seats > session.capacity) {
    return { ok: false as const, error: "sold_out", remaining: Math.max(0, session.capacity - used) };
  }

  const totalVnd = pkg.priceVnd;
  const holdExpiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000);
  const reference = makeReference();
  const name = input.customerName.trim();
  const phone = input.phone.trim();
  if (!name || !phone) {
    return { ok: false as const, error: "contact_required" };
  }

  const localeKey = input.locale === "en" ? "en" : "vi";
  const workshopTitle = pickLocalized(workshop.title, localeKey) || workshop.slug;
  const packageName = pickLocalized(pkg.name, localeKey) || pkg.slug;
  const lineName = `${workshopTitle} · ${packageName}`;
  const sessionDay = session.sessionDate.toISOString().slice(0, 10);

  const { sellerAssignmentForCity } = await import("@/lib/sellers");
  const sellerAssignment = await sellerAssignmentForCity(workshop.citySlug);
  if (!sellerAssignment) {
    return { ok: false as const, error: "seller_not_ready" };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Re-check inside transaction
      const active = await tx.workshopRegistration.findMany({
        where: {
          sessionId: session.id,
          OR: [
            { status: "confirmed" },
            {
              status: { in: ["held", "pending_payment"] },
              holdExpiresAt: { gt: new Date() },
            },
          ],
        },
        select: { seats: true },
      });
      const usedNow = active.reduce((sum, row) => sum + row.seats, 0);
      if (usedNow + seats > session.capacity) {
        throw new Error("sold_out");
      }

      const order = await tx.order.create({
        data: {
          reference,
          source: "workshop",
          sellerId: sellerAssignment.sellerId,
          sellerSnapshot: sellerAssignment.sellerSnapshot,
          locale: input.locale === "en" ? "en" : "vi",
          customerName: name,
          phone,
          email: input.email?.trim() || null,
          zone: workshop.citySlug,
          address: workshop.venueAddress || workshop.venueName || "Workshop",
          fulfillment: "pickup",
          notes: [
            `Workshop: ${workshopTitle}`,
            `Slug: ${workshop.slug}`,
            `Session: ${sessionDay}${session.startTime ? ` ${session.startTime}` : ""}`,
            `Package: ${packageName}`,
            `Adults ${adults} · Children ${children} · Trees ${trees}`,
            input.drinkChoice ? `Drink: ${input.drinkChoice}` : "",
            input.allergies ? `Allergies: ${input.allergies}` : "",
            input.photoConsent ? "Photo consent: yes" : "Photo consent: no",
          ]
            .filter(Boolean)
            .join("\n"),
          subtotal: totalVnd,
          deliveryTotal: totalVnd,
          paymentStatus: "unpaid",
          status: "new",
          paymentMethod: "vietqr",
          trackingToken: makeTrackingToken(),
          items: {
            create: [
              {
                slug: `workshop:${workshop.slug}:${pkg.slug}`,
                name: lineName,
                nameVi: vietnameseWorkshopName(workshop.title, pkg.name),
                price: totalVnd,
                qty: 1,
                image: workshop.coverImage || "/brand/logo-mark.png",
                kind: "workshop",
                note: `${sessionDay}${session.startTime ? ` · ${session.startTime}` : ""} · ${adults}A+${children}C · ${trees} tree(s)`,
              },
            ],
          },
        },
      });

      const registration = await tx.workshopRegistration.create({
        data: {
          reference,
          workshopId: workshop.id,
          sessionId: session.id,
          packageId: pkg.id,
          locale: input.locale === "en" ? "en" : "vi",
          customerName: name,
          phone,
          email: input.email?.trim() || null,
          adults,
          children,
          seats,
          trees,
          drinkChoice: input.drinkChoice?.trim() || "",
          allergies: input.allergies?.trim() || "",
          photoConsent: Boolean(input.photoConsent),
          totalVnd,
          status: "held",
          paymentStatus: "unpaid",
          holdExpiresAt,
          orderId: order.id,
        },
      });

      return { order, registration };
    });

    try {
      const { upsertBuyerCustomer } = await import("@/lib/customer-identity");
      const customerId = await upsertBuyerCustomer({
        name,
        phone,
        email: input.email?.trim() || null,
        preferredLocale: input.locale,
      });
      if (customerId) {
        await prisma.order.update({
          where: { id: result.order.id },
          data: { customerId },
        });
      }
    } catch (error) {
      // The booking remains valid and can be linked from the customer registry.
      console.error("[workshops] customer linking failed", error instanceof Error ? error.name : "unknown");
    }

    let payment: Awaited<ReturnType<typeof createPaymentIntentForOrder>> | null =
      null;
    let paymentError: string | null = null;
    if (input.preferPayment !== false) {
      try {
        payment = await createPaymentIntentForOrder({
          orderId: result.order.id,
          orderReference: reference,
          method: "vietqr",
          amount: totalVnd,
          citySlug: workshop.citySlug,
          locale: input.locale === "en" ? "en" : "vi",
        });
        await prisma.workshopRegistration.update({
          where: { id: result.registration.id },
          data: { status: "pending_payment", paymentStatus: "pending" },
        });
      } catch (err) {
        paymentError =
          err instanceof Error ? err.message : "payment_unavailable";
      }
    }

    // Reuse shop order mail when SMTP is configured (failures must not break booking).
    try {
      const { notifyOrderEmails } = await import("@/lib/mail/order-notify");
      await notifyOrderEmails({
        locale:
          input.locale === "en" ||
          input.locale === "ru" ||
          input.locale === "ko" ||
          input.locale === "zh"
            ? input.locale
            : "vi",
        reference,
        orderId: result.order.id,
        sellerName: sellerAssignment.snapshot.legalNameVi,
        sellerTaxCode: sellerAssignment.snapshot.taxCode,
        payUrl: result.order.trackingToken
          ? `${(process.env.NEXT_PUBLIC_SITE_URL || process.env.MAIL_PUBLIC_SITE_URL || "https://sistersflowers.vn").replace(/\/$/, "")}/${input.locale === "en" ? "en" : "vi"}/order/pay/${result.order.trackingToken}`
          : null,
        customerName: name,
        phone,
        email: input.email?.trim() || null,
        address: workshop.venueAddress || workshop.venueName || "Workshop",
        zone: workshop.citySlug,
        citySlug: workshop.citySlug,
        deliveryDate: null,
        deliveryTime: null,
        notes: result.order.notes,
        fulfillment: "pickup",
        paymentMethod: "vietqr",
        source: "workshop",
        paymentStatus: result.order.paymentStatus,
        depositAmount: result.order.depositAmount,
        recipientName: null,
        recipientPhone: null,
        cardMessage: null,
        items: [
          {
            name: lineName,
            qty: 1,
            price: totalVnd,
            sku: workshop.slug,
          },
        ],
        subtotal: totalVnd,
        deliveryFee: 0,
        deliveryTotal: totalVnd,
      });
    } catch {
      /* mail optional */
    }

    try {
      const { notifyStaffNewOrderPush } = await import("@/lib/staff-push");
      await notifyStaffNewOrderPush({
        orderId: result.order.id,
        reference,
        customerName: name,
        citySlug: workshop.citySlug,
        source: "workshop",
        fulfillment: "pickup",
        total: totalVnd,
      });
    } catch {
      /* push optional */
    }

    return {
      ok: true as const,
      registration: result.registration,
      orderId: result.order.id,
      reference,
      holdExpiresAt,
      holdMinutes: HOLD_MINUTES,
      payment,
      paymentError,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "register_failed";
    if (message === "sold_out") {
      return { ok: false as const, error: "sold_out" };
    }
    return { ok: false as const, error: message };
  }
}

export async function confirmRegistrationFromOrder(orderId: string) {
  const reg = await prisma.workshopRegistration.findFirst({
    where: { orderId },
  });
  if (!reg) return null;
  return prisma.workshopRegistration.update({
    where: { id: reg.id },
    data: {
      status: "confirmed",
      paymentStatus: "paid",
      holdExpiresAt: null,
    },
  });
}
