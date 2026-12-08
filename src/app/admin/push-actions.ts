"use server";

import { getStaffSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import {
  canEnableStaffPush,
  deleteStaffPushSubscription,
  getVapidPublicKey,
  notifyStaffNewOrderPush,
  upsertStaffPushSubscription,
} from "@/lib/staff-push";

/**
 * Never redirect from these actions — a thrown NEXT_REDIRECT during a
 * client transition crashes the whole admin page ("This page couldn't load").
 */
export async function saveStaffPushSubscriptionAction(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}) {
  try {
    const staff = await getStaffSession();
    if (!staff) return { ok: false as const, error: "auth" as const };
    if (!canEnableStaffPush(staff.role)) {
      return { ok: false as const, error: "role" as const };
    }
    if (!getVapidPublicKey()) {
      return { ok: false as const, error: "missing_vapid" as const };
    }

    const endpoint = String(input.endpoint || "").trim();
    const p256dh = String(input.p256dh || "").trim();
    const auth = String(input.auth || "").trim();
    if (!endpoint || !p256dh || !auth) {
      return { ok: false as const, error: "invalid" as const };
    }

    await upsertStaffPushSubscription({
      staffId: staff.id,
      endpoint,
      p256dh,
      auth,
      userAgent: input.userAgent || null,
    });

    return { ok: true as const };
  } catch (error) {
    console.error("[staff-push] save failed", error);
    return { ok: false as const, error: "server" as const };
  }
}

export async function removeStaffPushSubscriptionAction(input: {
  endpoint: string;
}) {
  try {
    const staff = await getStaffSession();
    if (!staff) return { ok: false as const, error: "auth" as const };

    const endpoint = String(input.endpoint || "").trim();
    if (!endpoint) return { ok: false as const, error: "invalid" as const };

    await deleteStaffPushSubscription({ staffId: staff.id, endpoint });
    return { ok: true as const };
  } catch (error) {
    console.error("[staff-push] remove failed", error);
    return { ok: false as const, error: "server" as const };
  }
}

/** Smoke-test Web Push to every subscribed owner/florist/manager device. */
export async function sendStaffPushTestAction() {
  try {
    const staff = await getStaffSession();
    if (!staff) return { ok: false as const, error: "auth" as const };
    if (!canEnableStaffPush(staff.role)) {
      return { ok: false as const, error: "role" as const };
    }
    if (!getVapidPublicKey()) {
      return { ok: false as const, error: "missing_vapid" as const };
    }

    const mine = await prisma.staffPushSubscription.count({
      where: { staffId: staff.id },
    });
    if (mine === 0) {
      return { ok: false as const, error: "no_device" as const };
    }

    const result = await notifyStaffNewOrderPush({
      orderId: "test",
      reference: "TEST-PUSH",
      saleCode: "TEST-PUSH",
      customerName: staff.name || staff.email || "Staff test",
      citySlug:
        staff.cityScope === "dalat" || staff.cityScope === "danang"
          ? staff.cityScope
          : "dalat",
      source: "studio",
      fulfillment: "pickup",
      total: 1000,
      deliveryDate: new Date().toISOString().slice(0, 10),
      deliveryTime: "now",
    });

    if (result.skipped === "missing_vapid") {
      return { ok: false as const, error: "missing_vapid" as const };
    }
    if (result.skipped === "no_subscribers" || result.sent === 0) {
      return {
        ok: false as const,
        error: "no_subscribers" as const,
        sent: result.sent,
        devices: result.devices,
      };
    }
    return {
      ok: true as const,
      sent: result.sent,
      devices: result.devices,
    };
  } catch (error) {
    console.error("[staff-push] test failed", error);
    return { ok: false as const, error: "server" as const };
  }
}
