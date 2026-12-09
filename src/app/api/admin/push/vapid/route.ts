import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import {
  canEnableStaffPush,
  getVapidPublicKey,
  getVapidStatus,
} from "@/lib/staff-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const staff = await getStaffSession();
  if (!staff || !canEnableStaffPush(staff.role)) {
    return NextResponse.json(
      { publicKey: null, error: "auth" as const },
      { status: 401 },
    );
  }
  const publicKey = getVapidPublicKey();
  if (!publicKey) {
    return NextResponse.json(
      {
        publicKey: null,
        error: "missing_vapid" as const,
        configured: false,
        status: getVapidStatus(),
      },
      { status: 503 },
    );
  }
  return NextResponse.json({
    publicKey,
    configured: true,
    error: null,
  });
}
