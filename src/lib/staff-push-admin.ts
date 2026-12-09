import { getStaffSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import {
  canEnableStaffPush,
  deleteAllStaffPushSubscriptions,
  deleteStaffPushSubscription,
  getVapidPublicKey,
  notifyStaffNewOrderPush,
  upsertStaffPushSubscription,
} from "@/lib/staff-push";

export type StaffPushAdminResult =
  | {
      ok: true;
      sent?: number;
      devices?: number;
      staffReached?: number;
      staffTargeted?: number;
      staffWithDevices?: number;
      failed?: number;
    }
  | {
      ok: false;
      error:
        | "auth"
        | "role"
        | "missing_vapid"
        | "invalid"
        | "server"
        | "no_device"
        | "no_subscribers"
        | "send_failed";
      sent?: number;
      devices?: number;
      staffReached?: number;
      staffTargeted?: number;
      staffWithDevices?: number;
      failed?: number;
      lastStatusCode?: number;
    };

export async function saveStaffPushSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
  replaceEndpoint?: string;
}): Promise<StaffPushAdminResult> {
  try {
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "auth" };
    if (!canEnableStaffPush(staff.role)) return { ok: false, error: "role" };
    if (!getVapidPublicKey()) return { ok: false, error: "missing_vapid" };

    const endpoint = String(input.endpoint || "").trim();
    const p256dh = String(input.p256dh || "").trim();
    const auth = String(input.auth || "").trim();
    if (!endpoint || !p256dh || !auth) return { ok: false, error: "invalid" };

    await upsertStaffPushSubscription({
      staffId: staff.id,
      endpoint,
      p256dh,
      auth,
      userAgent: input.userAgent || null,
    });

    const replaceEndpoint = String(input.replaceEndpoint || "").trim();
    if (replaceEndpoint && replaceEndpoint !== endpoint) {
      await deleteStaffPushSubscription({
        staffId: staff.id,
        endpoint: replaceEndpoint,
      });
    }

    return { ok: true };
  } catch (error) {
    console.error("[staff-push] save failed", error);
    return { ok: false, error: "server" };
  }
}

export async function removeStaffPushSubscription(input: {
  endpoint?: string;
  clearAll?: boolean;
}): Promise<StaffPushAdminResult> {
  try {
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "auth" };

    if (input.clearAll || !String(input.endpoint || "").trim()) {
      await deleteAllStaffPushSubscriptions(staff.id);
      return { ok: true };
    }

    const endpoint = String(input.endpoint || "").trim();
    await deleteStaffPushSubscription({ staffId: staff.id, endpoint });
    return { ok: true };
  } catch (error) {
    console.error("[staff-push] remove failed", error);
    return { ok: false, error: "server" };
  }
}

/**
 * Team test — same audience as a real new-order push for the clicker’s city.
 * Requires the clicker to have Enable on this phone (sanity check).
 */
export async function sendStaffPushTest(): Promise<StaffPushAdminResult> {
  try {
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "auth" };
    if (!canEnableStaffPush(staff.role)) return { ok: false, error: "role" };
    if (!getVapidPublicKey()) return { ok: false, error: "missing_vapid" };

    const mine = await prisma.staffPushSubscription.count({
      where: { staffId: staff.id },
    });
    if (mine === 0) return { ok: false, error: "no_device" };

    const citySlug =
      staff.cityScope === "dalat" || staff.cityScope === "danang"
        ? staff.cityScope
        : "dalat";

    // No onlyStaffId — broadcast like a real order to everyone in scope.
    const result = await notifyStaffNewOrderPush({
      orderId: "test",
      reference: "TEST-PUSH",
      saleCode: "TEST-PUSH",
      customerName: staff.name || staff.email || "Staff test",
      citySlug,
      source: "studio",
      fulfillment: "pickup",
      total: 1000,
      deliveryDate: new Date().toISOString().slice(0, 10),
      deliveryTime: "now",
    });

    if (result.skipped === "missing_vapid") {
      return { ok: false, error: "missing_vapid" };
    }
    if (result.skipped === "no_subscribers") {
      return {
        ok: false,
        error: "no_subscribers",
        sent: result.sent,
        devices: result.devices,
        staffReached: result.staffReached,
        staffTargeted: result.staffTargeted,
        staffWithDevices: result.staffWithDevices,
      };
    }
    if (result.sent === 0) {
      return {
        ok: false,
        error: "send_failed",
        sent: 0,
        devices: result.devices,
        failed: result.failed,
        staffReached: result.staffReached,
        staffTargeted: result.staffTargeted,
        staffWithDevices: result.staffWithDevices,
        lastStatusCode: result.lastStatusCode,
      };
    }
    return {
      ok: true,
      sent: result.sent,
      devices: result.devices,
      failed: result.failed,
      staffReached: result.staffReached,
      staffTargeted: result.staffTargeted,
      staffWithDevices: result.staffWithDevices,
    };
  } catch (error) {
    console.error("[staff-push] test failed", error);
    return { ok: false, error: "server" };
  }
}
