"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  hashStaffPassword,
  requireStaff,
} from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import {
  isCityScope,
  isStaffRole,
  type CityScope,
  type StaffRole,
} from "@/lib/staff-roles";

export async function createStaffAction(formData: FormData) {
  const actor = await requireStaff({ minRole: "owner" });
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const name = String(formData.get("name") || "").trim();
  const password = String(formData.get("password") || "");
  const roleRaw = String(formData.get("role") || "florist");
  const cityRaw = String(formData.get("cityScope") || "danang");
  const role: StaffRole = isStaffRole(roleRaw) ? roleRaw : "florist";
  const cityScope: CityScope = isCityScope(cityRaw) ? cityRaw : "danang";

  if (!email || !name || password.length < 8) {
    redirect("/admin/staff?error=1");
  }
  // Only an owner may create another owner
  if (role === "owner" && actor.role !== "owner") {
    redirect("/admin/staff?denied=1");
  }

  const existing = await prisma.staffUser.findUnique({ where: { email } });
  if (existing) redirect("/admin/staff?error=exists");

  await prisma.staffUser.create({
    data: {
      email,
      name,
      passwordHash: hashStaffPassword(password),
      role,
      cityScope,
      active: true,
    },
  });
  revalidatePath("/admin/staff");
  redirect("/admin/staff?saved=1");
}

export async function updateStaffAction(formData: FormData) {
  const actor = await requireStaff({ minRole: "owner" });
  const id = String(formData.get("id") || "");
  const name = String(formData.get("name") || "").trim();
  const roleRaw = String(formData.get("role") || "florist");
  const cityRaw = String(formData.get("cityScope") || "danang");
  const active = formData.get("active") === "on";
  const password = String(formData.get("password") || "");
  const role: StaffRole = isStaffRole(roleRaw) ? roleRaw : "florist";
  const cityScope: CityScope = isCityScope(cityRaw) ? cityRaw : "danang";

  if (!id || !name) redirect("/admin/staff?error=1");

  const target = await prisma.staffUser.findUnique({ where: { id } });
  if (!target) redirect("/admin/staff?error=1");

  // Never demote / deactivate the last active owner
  if (target.role === "owner" && (role !== "owner" || !active)) {
    const owners = await prisma.staffUser.count({
      where: { role: "owner", active: true, NOT: { id } },
    });
    if (owners === 0) redirect("/admin/staff?error=lastowner");
  }

  // Cannot change your own role away from owner while sole owner — covered above
  void actor;

  await prisma.staffUser.update({
    where: { id },
    data: {
      name,
      role,
      cityScope,
      active,
      ...(password.length >= 8
        ? { passwordHash: hashStaffPassword(password) }
        : {}),
    },
  });
  revalidatePath("/admin/staff");
  redirect("/admin/staff?saved=1");
}
