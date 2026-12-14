/**
 * Explicit IVORY seed. Refuses to run unless ANIMATION_STUDIO_SEED_IVORY=1.
 * Never imported by prisma/seed.ts or the production build.
 */
import { seedIvorySeries } from "../src/features/animation-studio/seed-ivory";
import { prisma } from "../src/lib/db";

async function main() {
  if (process.env.ANIMATION_STUDIO_SEED_IVORY !== "1") {
    console.error("Refusing to seed IVORY. Set ANIMATION_STUDIO_SEED_IVORY=1 for an explicit run.");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL || "";
  const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url) || url.includes("127.0.0.1") || url.includes("localhost");
  if (!local && process.env.ANIMATION_STUDIO_ALLOW_REMOTE_SEED !== "isolated") {
    console.error("Refusing to seed IVORY against a non-local database.");
    process.exit(1);
  }
  const series = await seedIvorySeries();
  console.log(`IVORY series ready: ${series.id}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "seed failed");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
