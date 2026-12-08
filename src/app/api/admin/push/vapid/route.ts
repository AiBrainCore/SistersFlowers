import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { canEnableStaffPush, getVapidPublicKey } from "@/lib/staff-push";

export const dynamic = "force-dynamic";

export async function GET() {
  const staff = await getStaffSession();
  if (!staff || !canEnableStaffPush(staff.role)) {
    return NextResponse.json({ publicKey: null }, { status: 401 });
  }
  return NextResponse.json({ publicKey: getVapidPublicKey() });
}
