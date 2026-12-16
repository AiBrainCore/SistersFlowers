import { NextResponse } from "next/server";
import { processB2bSendQueue } from "@/lib/b2b/queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Durable B2B campaign queue drain (Postgres claim/lease).
 * Auth: Authorization: Bearer $CRON_SECRET (or ?secret=)
 * Does not enable SMTP by itself — still requires emergency stop off + B2B_EMAIL_ENABLED.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ ok: false, error: "cron_not_configured" }, { status: 503 });
  }
  const auth = req.headers.get("authorization") || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const urlSecret = new URL(req.url).searchParams.get("secret") || "";
  if (bearer !== secret && urlSecret !== secret) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const limit = Math.min(
    25,
    Math.max(1, Number(new URL(req.url).searchParams.get("limit") || "5")),
  );
  const result = await processB2bSendQueue(limit);
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(req: Request) {
  return POST(req);
}
