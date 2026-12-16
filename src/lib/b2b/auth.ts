import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { canAccessSection } from "@/lib/staff-roles";

/** Owner-only gate for every B2B page, action, and export. */
export async function requireB2bOwner() {
  const staff = await requireStaff({ minRole: "owner" });
  if (!canAccessSection(staff.role, "b2bContacts")) {
    redirect("/admin?denied=1");
  }
  return staff;
}
