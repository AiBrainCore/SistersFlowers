import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { syncGooglePlaceSnapshots } from "@/lib/google-places-reviews";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Daily Google Places sync (≈2 Place Details calls).
 * Auth: Authorization: Bearer $CRON_SECRET (or ?secret=)
 * Optional: ?force=1 to ignore the 20h freshness skip.
 */
async function run(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "cron_not_configured" },
      { status: 503 },
    );
  }
  const auth = req.headers.get("authorization") || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const url = new URL(req.url);
  const urlSecret = url.searchParams.get("secret") || "";
  if (bearer !== secret && urlSecret !== secret) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const force = url.searchParams.get("force") === "1";
  const result = await syncGooglePlaceSnapshots({ force });
  if (result.ok) {
    revalidateTag("google-reviews", { expire: 0 });
  }
  return NextResponse.json({ ok: result.ok, ...result });
}

export async function POST(req: Request) {
  return run(req);
}

export async function GET(req: Request) {
  return run(req);
}
