import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/admin-auth";
import { canAccessSection } from "@/lib/staff-roles";
import { contactsToCsv } from "@/lib/b2b/csv";
import { prisma } from "@/lib/db";

export async function GET() {
  const staff = await requireStaff({ minRole: "owner" });
  if (!canAccessSection(staff.role, "b2bContacts")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const rows = await prisma.b2bContact.findMany({
    where: { stage: { not: "archived" } },
    orderBy: { companyName: "asc" },
  });
  const csv = contactsToCsv(rows);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="b2b-contacts.csv"',
      "Cache-Control": "no-store",
    },
  });
}
