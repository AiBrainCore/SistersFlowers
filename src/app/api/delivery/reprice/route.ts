import { NextResponse } from "next/server";
import { repriceDeliveryQuote } from "@/lib/delivery-engine/reprice-request";

export const dynamic = "force-dynamic";

/** Recalculate the fee from a saved distance. Does not call VIETMAP. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    token?: string;
    subtotalVnd?: number;
  } | null;
  const result = await repriceDeliveryQuote({
    token: body?.token,
    subtotalVnd: Math.round(Number(body?.subtotalVnd) || 0),
  });
  return NextResponse.json(result.body, { status: result.status });
}
