import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { prisma } from "@/lib/db";
import {
  canAccessPath,
  isCityScope,
  isStaffRole,
  roleAtLeast,
  type CityScope,
  type StaffRole,
} from "@/lib/staff-roles";

const COOKIE = "sf_admin";
const MAX_AGE = 60 * 60 * 24 * 14;

export type StaffSession = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  cityScope: CityScope;
};

function secret() {
  return process.env.ADMIN_SECRET || "dev-secret";
}

function legacyPassword() {
  return process.env.ADMIN_PASSWORD || "sisters-admin";
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

export function hashStaffPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyStaffPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  try {
    const a = Buffer.from(hash, "hex");
    const b = scryptSync(password, salt, 64);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** @deprecated Shared password — only used to bootstrap the first owner. */
export function verifyAdminPassword(password: string) {
  const expected = legacyPassword();
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function encodeSession(staffId: string) {
  const exp = String(Date.now() + MAX_AGE * 1000);
  const payload = `v2.${staffId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export async function setStaffSession(staffId: string) {
  const jar = await cookies();
  jar.set(COOKIE, encodeSession(staffId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  jar.set("sf_staff", "1", {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

/** @deprecated Prefer setStaffSession */
export async function setAdminSession() {
  await ensureBootstrapOwner();
  const owner = await prisma.staffUser.findFirst({
    where: { role: "owner", active: true },
    orderBy: { createdAt: "asc" },
  });
  if (!owner) throw new Error("No owner staff user");
  await setStaffSession(owner.id);
}

export async function clearAdminSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
  jar.delete("sf_staff");
}

async function readStaffIdFromCookie(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length < 3) return null;

  // Legacy cookie: ok.<ts>.<sig> — treat as bootstrap owner if still present
  if (parts[0] === "ok") {
    const sig = parts.pop()!;
    const token = parts.join(".");
    const expected = sign(token);
    try {
      if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    } catch {
      return null;
    }
    await ensureBootstrapOwner();
    const owner = await prisma.staffUser.findFirst({
      where: { role: "owner", active: true },
      orderBy: { createdAt: "asc" },
    });
    return owner?.id ?? null;
  }

  // v2.<id>.<exp>.<sig>
  if (parts[0] !== "v2" || parts.length < 4) return null;
  const sig = parts.pop()!;
  const payload = parts.join(".");
  const expected = sign(payload);
  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  const [, staffId, exp] = parts;
  if (!staffId || !exp || Number(exp) < Date.now()) return null;
  return staffId;
}

/**
 * Create the first owner from env if the StaffUser table is empty.
 * Email: STAFF_OWNER_EMAIL (default owner@sistersflowers.vn)
 * Password: ADMIN_PASSWORD (same as the old shared admin password)
 */
export async function ensureBootstrapOwner() {
  const count = await prisma.staffUser.count();
  if (count > 0) return null;
  const email = (
    process.env.STAFF_OWNER_EMAIL || "owner@sistersflowers.vn"
  )
    .trim()
    .toLowerCase();
  const password = legacyPassword();
  return prisma.staffUser.create({
    data: {
      email,
      name: "Owner",
      passwordHash: hashStaffPassword(password),
      role: "owner",
      cityScope: "both",
      active: true,
    },
  });
}

/** Per-request memo — AdminShell + page both call requireStaff. */
export const getStaffSession = cache(
  async (): Promise<StaffSession | null> => {
    const staffId = await readStaffIdFromCookie();
    if (!staffId) return null;
    const row = await prisma.staffUser.findUnique({ where: { id: staffId } });
    if (!row || !row.active) return null;
    if (!isStaffRole(row.role) || !isCityScope(row.cityScope)) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      cityScope: row.cityScope,
    };
  },
);

export async function isAdminAuthenticated() {
  return Boolean(await getStaffSession());
}

export async function requireStaff(opts?: {
  minRole?: StaffRole;
  /** When set, redirect if the current path section is above the role. */
  pathname?: string;
}): Promise<StaffSession> {
  const staff = await getStaffSession();
  if (!staff) redirect("/admin/login");
  if (opts?.minRole && !roleAtLeast(staff.role, opts.minRole)) {
    redirect("/admin?denied=1");
  }
  if (opts?.pathname && !canAccessPath(staff.role, opts.pathname)) {
    redirect("/admin?denied=1");
  }
  return staff;
}

/** Authenticate email + password; returns staff or null. */
export async function authenticateStaff(email: string, password: string) {
  await ensureBootstrapOwner();
  const normalized = email.trim().toLowerCase();
  const row = await prisma.staffUser.findUnique({ where: { email: normalized } });
  if (!row || !row.active) return null;
  if (!verifyStaffPassword(password, row.passwordHash)) return null;
  await prisma.staffUser.update({
    where: { id: row.id },
    data: { lastLoginAt: new Date() },
  });
  return row;
}
