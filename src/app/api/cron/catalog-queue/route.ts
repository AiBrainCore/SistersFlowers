import { NextResponse } from "next/server";
import { processCatalogQueue } from "@/lib/catalog-ai/queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Process pending catalog analysis and missing translations.
 * Auth: Authorization: Bearer $CRON_SECRET (or ?secret=)
 */
async function run(req: Request) {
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
  const result = await processCatalogQueue();
  return NextResponse.json(result);
}

export async function POST(req: Request) {
  return run(req);
}

export async function GET(req: Request) {
  return run(req);
}
