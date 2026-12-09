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

function staffRedirect(
  extra: Record<string, string> = {},
  editId?: string | null,
): never {
  const params = new URLSearchParams(extra);
  if (editId) params.set("edit", editId);
  const q = params.toString();
  redirect(q ? `/admin/staff?${q}` : "/admin/staff");
}

export async function createStaffAction(formData: FormData) {
  const actor = await requireStaff({ minRole: "owner" });
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const name = String(formData.get("name") || "").trim();
  const password = String(formData.get("password") || "");
  const roleRaw = String(formData.get("role") || "florist");
  const cityRaw = String(formData.get("cityScope") || "danang");
  const notifyLocaleRaw = String(formData.get("notifyLocale") || "vi")
    .trim()
    .toLowerCase();
  const notifyLocale = notifyLocaleRaw === "en" ? "en" : "vi";
  const role: StaffRole = isStaffRole(roleRaw) ? roleRaw : "florist";
  const cityScope: CityScope = isCityScope(cityRaw) ? cityRaw : "danang";

  if (!email || !name || password.length < 8) {
    staffRedirect({ error: "1" });
  }
  if (role === "owner" && actor.role !== "owner") {
    staffRedirect({ denied: "1" });
  }

  const existing = await prisma.staffUser.findUnique({ where: { email } });
  if (existing) staffRedirect({ error: "exists" });

  await prisma.staffUser.create({
    data: {
      email,
      name,
      passwordHash: hashStaffPassword(password),
      role,
      cityScope,
      notifyLocale,
      active: true,
    },
  });
  revalidatePath("/admin/staff");
  staffRedirect({ saved: "1" });
}

export async function updateStaffAction(formData: FormData) {
  const actor = await requireStaff({ minRole: "owner" });
  const id = String(formData.get("id") || "");
  const name = String(formData.get("name") || "").trim();
  const roleRaw = String(formData.get("role") || "florist");
  const cityRaw = String(formData.get("cityScope") || "danang");
  const notifyLocaleRaw = String(formData.get("notifyLocale") || "vi")
    .trim()
    .toLowerCase();
  const notifyLocale = notifyLocaleRaw === "en" ? "en" : "vi";
  const active = formData.get("active") === "on";
  const password = String(formData.get("password") || "");
  const role: StaffRole = isStaffRole(roleRaw) ? roleRaw : "florist";
  const cityScope: CityScope = isCityScope(cityRaw) ? cityRaw : "danang";

  if (!id || !name) staffRedirect({ error: "1" }, id || null);

  const target = await prisma.staffUser.findUnique({ where: { id } });
  if (!target) staffRedirect({ error: "1" });

  if (target.role === "owner" && (role !== "owner" || !active)) {
    const owners = await prisma.staffUser.count({
      where: { role: "owner", active: true, NOT: { id } },
    });
    if (owners === 0) staffRedirect({ error: "lastowner" }, id);
  }

  void actor;

  await prisma.staffUser.update({
    where: { id },
    data: {
      name,
      role,
      cityScope,
      notifyLocale,
      active,
      ...(password.length >= 8
        ? { passwordHash: hashStaffPassword(password) }
        : {}),
    },
  });
  revalidatePath("/admin/staff");
  staffRedirect({ saved: "1" });
}

/** Quick active ↔ inactive toggle from the list switch. */
export async function setStaffActiveAction(formData: FormData) {
  await requireStaff({ minRole: "owner" });
  const id = String(formData.get("id") || "");
  const nextActive = String(formData.get("active") || "") === "1";
  if (!id) staffRedirect({ error: "1" });

  const target = await prisma.staffUser.findUnique({ where: { id } });
  if (!target) staffRedirect({ error: "1" });

  if (target.role === "owner" && !nextActive) {
    const owners = await prisma.staffUser.count({
      where: { role: "owner", active: true, NOT: { id } },
    });
    if (owners === 0) staffRedirect({ error: "lastowner" });
  }

  await prisma.staffUser.update({
    where: { id },
    data: { active: nextActive },
  });
  revalidatePath("/admin/staff");
  staffRedirect({ saved: "1" });
}

export async function deleteStaffAction(formData: FormData) {
  const actor = await requireStaff({ minRole: "owner" });
  const id = String(formData.get("id") || "");
  if (!id) staffRedirect({ error: "1" });

  const target = await prisma.staffUser.findUnique({ where: { id } });
  if (!target) staffRedirect({ error: "1" });

  if (target.id === actor.id) {
    staffRedirect({ error: "self" });
  }

  if (target.role === "owner" && target.active) {
    const owners = await prisma.staffUser.count({
      where: { role: "owner", active: true, NOT: { id } },
    });
    if (owners === 0) staffRedirect({ error: "lastowner" });
  }

  await prisma.staffUser.delete({ where: { id } });
  revalidatePath("/admin/staff");
  staffRedirect({ deleted: "1" });
}
