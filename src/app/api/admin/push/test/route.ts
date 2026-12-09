import { NextResponse } from "next/server";
import { getVapidStatus } from "@/lib/staff-push";
import { sendStaffPushTest } from "@/lib/staff-push-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const result = await sendStaffPushTest();
  const status =
    result.ok
      ? 200
      : result.error === "auth"
        ? 401
        : result.error === "role"
          ? 403
          : result.error === "missing_vapid"
            ? 503
            : result.error === "no_device" ||
                result.error === "no_subscribers" ||
                result.error === "send_failed"
              ? 409
              : 500;
  return NextResponse.json(
    result.ok || result.error !== "missing_vapid"
      ? result
      : { ...result, status: getVapidStatus() },
    { status },
  );
}
