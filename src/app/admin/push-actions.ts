"use server";

import { requireStaff } from "@/lib/admin-auth";
import {
  canEnableStaffPush,
  deleteStaffPushSubscription,
  getVapidPublicKey,
  upsertStaffPushSubscription,
} from "@/lib/staff-push";

export async function saveStaffPushSubscriptionAction(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}) {
  const staff = await requireStaff({ minRole: "florist" });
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
}

export async function removeStaffPushSubscriptionAction(input: {
  endpoint: string;
}) {
  const staff = await requireStaff({ minRole: "florist" });
  const endpoint = String(input.endpoint || "").trim();
  if (!endpoint) return { ok: false as const, error: "invalid" as const };

  await deleteStaffPushSubscription({ staffId: staff.id, endpoint });
  return { ok: true as const };
}
