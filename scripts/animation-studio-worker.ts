/**
 * Bounded Animation Studio worker. Processes a small batch of queued mock jobs and exits.
 * Does not call paid providers.
 */
import { processQueuedJobs } from "../src/features/animation-studio/jobs";
import { prisma } from "../src/lib/db";

async function main() {
  const limit = Math.min(5, Math.max(1, Number(process.env.ANIMATION_STUDIO_WORKER_LIMIT || 3)));
  const results = await processQueuedJobs(limit);
  console.log(`Processed ${results.length} animation job(s).`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "worker failed");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
