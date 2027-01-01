import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAutomaticallySafeMigration,
  pendingMigrationRisks,
} from "./deploy-migration-policy";

describe("automatic migration gate", () => {
  it("allows only simple additive DDL", () => {
    assert.equal(isAutomaticallySafeMigration(`
      -- A new optional table for a future release.
      CREATE TABLE "FutureTable" ("id" text PRIMARY KEY);
      CREATE INDEX "FutureTable_id_idx" ON "FutureTable" ("id");
    `), true);
    assert.equal(isAutomaticallySafeMigration("CREATE TYPE \"FutureState\" AS ENUM ('ready');"), true);
  });

  it("refuses removals, data rewrites and unknown SQL even behind comments", () => {
    for (const sql of [
      'DROP TABLE public."CardPrintProfile" RESTRICT;',
      'ALTER TABLE "Order" DROP COLUMN "cardMessage";',
      'ALTER TABLE "Order" ADD COLUMN "required" text NOT NULL;',
      'DELETE FROM "Order";',
      'UPDATE "Order" SET "status" = \'paid\';',
      "DO $$ BEGIN EXECUTE 'DROP TABLE x'; END $$;",
      'CREATE TABLE "New" (id text); DROP TABLE "Old";',
      "SELECT 1;",
      "-- nothing to apply",
    ]) {
      assert.equal(isAutomaticallySafeMigration(sql), false, sql);
    }
  });

  it("inspects only migrations not already applied", () => {
    const migrations = [
      { name: "20270101090000_archive", sql: 'DROP TABLE "Old";' },
      { name: "20270102000000_add", sql: 'CREATE TABLE "New" (id text);' },
      { name: "20270103000000_unknown", sql: 'ALTER TABLE "New" RENAME TO "Other";' },
    ];
    assert.deepEqual(
      pendingMigrationRisks(migrations, new Set(["20270101090000_archive"])),
      ["20270103000000_unknown"],
    );
    assert.deepEqual(
      pendingMigrationRisks(migrations, new Set()),
      ["20270101090000_archive", "20270103000000_unknown"],
    );
  });
});
