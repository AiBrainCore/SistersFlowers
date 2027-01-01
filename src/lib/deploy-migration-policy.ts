/**
 * Intentionally narrow: only additive, standalone DDL runs in the automatic
 * deploy. Anything else needs a reviewed expand/contract release and a manual
 * migration after a verified backup. A false positive delays a release; a
 * false negative can break the live app while Next builds.
 */
export function isAutomaticallySafeMigration(sql: string): boolean {
  const withoutComments = sql
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/--[^\r\n]*/g, "");

  if (/\b(DROP|TRUNCATE|ALTER|DELETE|UPDATE|INSERT|RENAME|EXECUTE|DO|REVOKE|GRANT)\b/i.test(withoutComments)) {
    return false;
  }

  const statements = withoutComments.split(";").map((part) => part.trim()).filter(Boolean);
  if (statements.length === 0) return false;

  return statements.every((statement) =>
    /^CREATE\s+(?:TABLE|SCHEMA|TYPE|(?:UNIQUE\s+)?INDEX)\s+/i.test(statement) ||
    /^COMMENT\s+ON\s+/i.test(statement)
  );
}

export function pendingMigrationRisks(
  migrations: ReadonlyArray<{ name: string; sql: string }>,
  applied: ReadonlySet<string>,
): string[] {
  return migrations
    .filter((migration) => !applied.has(migration.name))
    .filter((migration) => !isAutomaticallySafeMigration(migration.sql))
    .map((migration) => migration.name);
}
