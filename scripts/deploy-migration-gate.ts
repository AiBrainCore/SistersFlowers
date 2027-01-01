/**
 * Read-only production preflight. Exit nonzero before npm run build (which
 * runs prisma migrate deploy) when a pending migration is not clearly additive.
 * The manual expand/contract release procedure is documented separately.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { pendingMigrationRisks } from "../src/lib/deploy-migration-policy";

async function main() {
  const prisma = new PrismaClient();
  let applied: Set<string>;
  try {
    const rows = await prisma.$queryRaw<
      Array<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>
    >`SELECT migration_name, finished_at, rolled_back_at FROM public."_prisma_migrations"`;
    if (rows.some((row) => row.finished_at === null && row.rolled_back_at === null)) {
      throw new Error("Unresolved failed migration; manual recovery required.");
    }
    applied = new Set(
      rows.filter((row) => row.finished_at !== null && row.rolled_back_at === null)
        .map((row) => row.migration_name),
    );
  } finally {
    await prisma.$disconnect();
  }

  const migrationsDir = join(process.cwd(), "prisma/migrations");
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const names = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const pending = names.filter((name) => !applied.has(name));
  const migrations = await Promise.all(pending.map(async (name) => ({
    name,
    sql: await readFile(join(migrationsDir, name, "migration.sql"), "utf8"),
  })));
  const risks = pendingMigrationRisks(migrations, applied);
  if (risks.length > 0) {
    console.error(
      `Blocked automatic deploy: migration(s) require manual expand/contract review: ${risks.join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }
  console.info(`Migration preflight passed (${pending.length} additive migration(s) pending).`);
}

main().catch(() => {
  // Avoid printing credentials or SQL from a database error to public deploy logs.
  console.error("Migration preflight unavailable or incomplete; automatic deploy blocked.");
  process.exitCode = 1;
});
