/**
 * Set Christmas in Bloom 2026 sessions to 5–6 December (local calendar days).
 * Safe to re-run. Run on VPS / Mac with DATABASE_URL:
 *   node scripts/fix-workshop-christmas-dates.mjs
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SLUG = "christmas-in-bloom-2026";
const TARGETS = [
  { sortOrder: 0, sessionDate: new Date("2026-12-05T12:00:00.000Z") },
  { sortOrder: 1, sessionDate: new Date("2026-12-06T12:00:00.000Z") },
];

async function main() {
  const workshop = await prisma.workshop.findUnique({
    where: { slug: SLUG },
    include: { sessions: { orderBy: { sortOrder: "asc" } } },
  });
  if (!workshop) {
    console.error(`Workshop ${SLUG} not found — run seed-workshop-christmas.mjs first`);
    process.exitCode = 1;
    return;
  }

  for (const target of TARGETS) {
    const session = workshop.sessions.find((s) => s.sortOrder === target.sortOrder);
    if (!session) {
      console.warn(`No session with sortOrder=${target.sortOrder} — skip`);
      continue;
    }
    const before = session.sessionDate.toISOString().slice(0, 10);
    const after = target.sessionDate.toISOString().slice(0, 10);
    if (before === after) {
      console.log(`session ${session.id} already ${after}`);
      continue;
    }
    await prisma.workshopSession.update({
      where: { id: session.id },
      data: { sessionDate: target.sessionDate },
    });
    console.log(`session ${session.id}: ${before} → ${after}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
