import { NextResponse } from "next/server";
import { removeStaffPushSubscription } from "@/lib/staff-push-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const result = await removeStaffPushSubscription({
    endpoint: body.endpoint ? String(body.endpoint) : undefined,
    clearAll: Boolean(body.clearAll),
  });

  const status = result.ok ? 200 : result.error === "auth" ? 401 : 500;
  return NextResponse.json(result, { status });
}
