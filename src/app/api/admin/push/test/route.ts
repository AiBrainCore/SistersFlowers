import { NextResponse } from "next/server";
import { getVapidStatus } from "@/lib/staff-push";
import { sendStaffPushTest } from "@/lib/staff-push-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let endpoint: string | null = null;
  try {
    const body = (await request.json()) as { endpoint?: string };
    endpoint = String(body?.endpoint || "").trim() || null;
  } catch {
    // Empty body is fine — falls back to all devices on this staff account.
  }

  const result = await sendStaffPushTest({ endpoint });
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
