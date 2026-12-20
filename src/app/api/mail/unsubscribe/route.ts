import { NextResponse } from "next/server";
import {
  suppressEmail,
  verifyUnsubscribeToken,
} from "@/lib/mail/unsubscribe";

/** One-click unsubscribe (RFC 8058). GET must not change subscription state. */
export async function GET() {
  return NextResponse.json({ ok: true, confirmRequired: true });
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  let token = url.searchParams.get("token");
  if (!token) {
    const body = await request.text();
    const params = new URLSearchParams(body);
    token = params.get("token");
  }
  const email = verifyUnsubscribeToken(token);
  if (!email) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  await suppressEmail(email, "unsubscribe_one_click");
  return NextResponse.json({ ok: true });
}
