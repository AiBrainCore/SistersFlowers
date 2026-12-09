import { NextResponse } from "next/server";
import { saveStaffPushSubscription } from "@/lib/staff-push-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
  }

  const result = await saveStaffPushSubscription({
    endpoint: String(body.endpoint || ""),
    p256dh: String(body.p256dh || ""),
    auth: String(body.auth || ""),
    userAgent: body.userAgent ? String(body.userAgent) : undefined,
    replaceEndpoint: body.replaceEndpoint
      ? String(body.replaceEndpoint)
      : undefined,
  });

  const status =
    result.ok
      ? 200
      : result.error === "auth"
        ? 401
        : result.error === "role"
          ? 403
          : result.error === "missing_vapid"
            ? 503
            : result.error === "invalid"
              ? 400
              : 500;
  return NextResponse.json(result, { status });
}
