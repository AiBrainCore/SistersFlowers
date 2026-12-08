import webpush from "web-push";
import { prisma } from "@/lib/db";
import { siteUrl } from "@/lib/seo";
import type { CityScope, StaffRole } from "@/lib/staff-roles";

export type StaffPushTarget = {
  role: StaffRole | string;
  cityScope: CityScope | string;
  active: boolean;
};

/**
 * Owners always; managers + florists when city matches (or scope is both).
 */
export function staffShouldReceiveOrderPush(
  staff: StaffPushTarget,
  citySlug: string | null | undefined,
): boolean {
  if (!staff.active) return false;
  if (staff.role === "owner") return true;
  if (staff.role !== "florist" && staff.role !== "manager") return false;
  if (staff.cityScope === "both") return true;
  if (!citySlug) return false;
  return staff.cityScope === citySlug;
}

export function canEnableStaffPush(role: StaffRole | string): boolean {
  return role === "owner" || role === "manager" || role === "florist";
}

function vapidConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:info@sistersflowers.vn";
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

export function getVapidPublicKey(): string | null {
  return vapidConfig()?.publicKey || null;
}

function ensureWebPushConfigured() {
  const cfg = vapidConfig();
  if (!cfg) return null;
  webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
  return cfg;
}

export type NewOrderPushInput = {
  orderId: string;
  reference: string;
  saleCode?: string | null;
  customerName: string;
  citySlug?: string | null;
  source: "shop" | "studio" | "workshop";
  fulfillment?: string | null;
  /** VND total (deliveryTotal). */
  total?: number | null;
  deliveryDate?: string | null;
  deliveryTime?: string | null;
};

function cityLabel(slug: string | null | undefined) {
  if (slug === "dalat") return "Đà Lạt";
  if (slug === "danang") return "Đà Nẵng";
  return slug?.trim() || "";
}

function formatVndShort(amount: number) {
  try {
    return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + "₫";
  } catch {
    return `${Math.round(amount)}₫`;
  }
}

export function buildPushPayload(input: NewOrderPushInput) {
  const code = (input.saleCode || input.reference).trim();
  const city = cityLabel(input.citySlug);
  const sourceLabel =
    input.source === "studio"
      ? "Studio"
      : input.source === "workshop"
        ? "Workshop"
        : "Web";
  const fulfillment =
    input.fulfillment === "pickup"
      ? "Pickup"
      : input.fulfillment
        ? "Delivery"
        : "";
  const when = [input.deliveryDate?.trim(), input.deliveryTime?.trim()]
    .filter(Boolean)
    .join(" ");
  const total =
    typeof input.total === "number" && Number.isFinite(input.total)
      ? formatVndShort(input.total)
      : "";

  const title = `Đơn mới · ${code}`;
  const bodyParts = [
    input.customerName.trim() || "Khách",
    total,
    when,
    fulfillment,
    city,
    sourceLabel,
  ].filter(Boolean);

  return {
    title,
    body: bodyParts.join(" · "),
    url:
      input.orderId === "test"
        ? "/admin/orders"
        : `/admin/orders/${input.orderId}`,
    tag: `order-${input.orderId}`,
  };
}

export async function notifyStaffNewOrderPush(input: NewOrderPushInput) {
  if (!ensureWebPushConfigured()) {
    console.warn(
      "[staff-push] skipped — missing VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY on this server",
    );
    return { sent: 0, skipped: "missing_vapid" as const, devices: 0 };
  }

  const citySlug = input.citySlug?.trim() || null;
  const staffRows = await prisma.staffUser.findMany({
    where: {
      active: true,
      OR: [
        { role: "owner" },
        {
          role: { in: ["florist", "manager"] },
          ...(citySlug
            ? { OR: [{ cityScope: citySlug }, { cityScope: "both" }] }
            : { cityScope: "both" }),
        },
      ],
    },
    select: {
      id: true,
      role: true,
      cityScope: true,
      active: true,
      pushSubscriptions: {
        select: { id: true, endpoint: true, p256dh: true, auth: true },
      },
    },
  });

  const targets = staffRows.filter((row) =>
    staffShouldReceiveOrderPush(row, citySlug),
  );
  const devices = targets.reduce(
    (sum, row) => sum + row.pushSubscriptions.length,
    0,
  );
  if (devices === 0) {
    console.warn(
      "[staff-push] no device subscriptions for targets",
      JSON.stringify({
        citySlug,
        staff: targets.map((t) => ({ id: t.id, role: t.role })),
      }),
    );
    return { sent: 0, skipped: "no_subscribers" as const, devices: 0 };
  }

  const payload = buildPushPayload(input);
  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url,
    tag: payload.tag,
  });

  let sent = 0;
  const staleIds: string[] = [];

  await Promise.all(
    targets.flatMap((staff) =>
      staff.pushSubscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            body,
            {
              TTL: 60 * 60,
              urgency: "high",
            },
          );
          sent += 1;
        } catch (error) {
          const statusCode =
            error && typeof error === "object" && "statusCode" in error
              ? Number((error as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            staleIds.push(sub.id);
          } else {
            console.error(
              "[staff-push] send failed",
              sub.endpoint.slice(0, 48),
              error,
            );
          }
        }
      }),
    ),
  );

  if (staleIds.length) {
    await prisma.staffPushSubscription.deleteMany({
      where: { id: { in: staleIds } },
    });
  }

  console.info(
    "[staff-push] notified",
    JSON.stringify({
      orderId: input.orderId,
      code: input.saleCode || input.reference,
      sent,
      devices,
      citySlug,
    }),
  );

  return { sent, skipped: null, devices };
}

export async function upsertStaffPushSubscription(input: {
  staffId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}) {
  return prisma.staffPushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: {
      staffId: input.staffId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent || null,
    },
    update: {
      staffId: input.staffId,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent || null,
    },
  });
}

export async function deleteStaffPushSubscription(input: {
  staffId: string;
  endpoint: string;
}) {
  return prisma.staffPushSubscription.deleteMany({
    where: { staffId: input.staffId, endpoint: input.endpoint },
  });
}

export async function staffHasPushSubscription(staffId: string) {
  try {
    const count = await prisma.staffPushSubscription.count({
      where: { staffId },
    });
    return count > 0;
  } catch (error) {
    // Missing migration / DB blip must not take down every admin page.
    console.error("[staff-push] has-subscription", error);
    return false;
  }
}

/** Absolute admin URL for notification click (unused helper for tests/docs). */
export function staffOrderAdminUrl(orderId: string) {
  return siteUrl(`/admin/orders/${orderId}`);
}
