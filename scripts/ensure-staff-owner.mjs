#!/usr/bin/env node
/**
 * Bootstrap / repair the first StaffUser owner.
 *
 * Env:
 *   DATABASE_URL       — required
 *   STAFF_OWNER_EMAIL  — default owner@sistersflowers.vn
 *   ADMIN_PASSWORD     — password for a newly created owner (default sisters-admin)
 *   STAFF_OWNER_NAME   — display name (default Owner)
 *
 * Safe to re-run: if any StaffUser exists, exits without creating another.
 */
import { createHash, randomBytes, scryptSync } from "crypto";
import { PrismaClient } from "@prisma/client";

function hashStaffPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

const prisma = new PrismaClient();

async function main() {
  const count = await prisma.staffUser.count();
  if (count > 0) {
    const owners = await prisma.staffUser.findMany({
      where: { role: "owner", active: true },
      select: { email: true, name: true, cityScope: true },
      orderBy: { createdAt: "asc" },
    });
    console.log(`StaffUser table has ${count} row(s). No bootstrap needed.`);
    for (const o of owners) {
      console.log(`  owner: ${o.email} (${o.name}) · ${o.cityScope}`);
    }
    return;
  }

  const email = (
    process.env.STAFF_OWNER_EMAIL || "owner@sistersflowers.vn"
  )
    .trim()
    .toLowerCase();
  const name = (process.env.STAFF_OWNER_NAME || "Owner").trim() || "Owner";
  const password = process.env.ADMIN_PASSWORD || "sisters-admin";

  const row = await prisma.staffUser.create({
    data: {
      email,
      name,
      passwordHash: hashStaffPassword(password),
      role: "owner",
      cityScope: "both",
      active: true,
    },
  });

  // Fingerprint only — never print the password.
  const fingerprint = createHash("sha256")
    .update(password)
    .digest("hex")
    .slice(0, 8);
  console.log(`Created owner ${row.email} (password sha256…${fingerprint}).`);
  console.log("Sign in at /admin/login with that email + ADMIN_PASSWORD.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
