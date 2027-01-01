# Production migration safety

## What this change enforces in code

`scripts/deploy-production.sh` checks the **pending** Prisma migrations
against the production migration history *before* `npm run build` can execute
`prisma migrate deploy`. A pending migration containing `DROP`, `ALTER`,
`DELETE`, `UPDATE`, `TRUNCATE`, `INSERT`, `RENAME`, `DO`, `EXECUTE`, permission
changes or unrecognized SQL blocks the **entire automatic deploy**. The live
build remains in place. Only clearly additive `CREATE TABLE`, `CREATE INDEX`,
`CREATE SCHEMA`, `CREATE TYPE` and comments pass automatically.

The preflight is deliberately conservative, and fails closed if the database
cannot be reached or a migration is incomplete. It checks all pending
migrations, not just files changed in the most recent commit. There is no
environment-variable override: a reviewer cannot accidentally turn the
safeguard off when triggering the webhook or cron.

An ordinary code-only change still deploys automatically. The public
`/api/deploy` health response reports `releaseSha` only when its SHA marker
matches the serving build ID. Deployment logs are available only with the
existing deploy bearer credential; the public health response does not return
their database and operational details.

## Risky migration release procedure (manual; not executed by this PR)

1. Review the migration in CI on disposable Postgres. Confirm a recent,
   independently stored production backup and its retention and restore owner.
   The deploy script **does not make a backup**. If the backup cannot be
   independently verified, stop. A backup within the same database is not a
   disaster-recovery backup.
2. Verify a fresh pre-change full backup using the existing private backup
   infrastructure. Record SHA-256, size, database version, location, and
   permissions in a private operations record; restore it to an **isolated**
   database and verify the affected table and row counts. Never test a
   restore on production. Only after this step should the founder approve
   the migration.
3. Use an expand/contract release: first deploy application code that works
   with both the old and new schemas while the old schema is still present.
   Test the *currently serving* application against the migrated schema in
   isolation, including writes. A successful build of the new application
   alone cannot prove the previous version is safe during the build window.
4. In a separately approved maintenance step, apply the risky migration
   manually while the compatible version serves traffic. The automatic
   script will refuse to apply it on its own. Check migration status and
   application health before the final code-only deploy. If the new build
   fails, the compatible old build must still work with the migrated DB.
5. After release, verify the live SHA, runtime smoke checks, DB state and
   logs. Preserve the private backup until the restore window closes.

To automate step 2 later without adding a paid service, the VPS backup
operator must first identify the **existing** off-host private backup target
and retention policy. A root-only local `pg_dump -Fc` can be checksum-checked
and restore-tested, then copied to that target. The operator must also verify
the VPS has a matching `pg_dump`/`pg_restore` version and a safe credentials
path. Do not silently substitute the public `catalog` Storage bucket or the
same production database for an independent backup.

## Remaining controls outside the codebase

- GitHub currently does not protect `main`; passing CI is not a required
  condition for merge. An administrator must enable branch protection and
  required CI checks. The auto-deploy workflow triggers on *every* push to
  `main`, and VPS cron can deploy even if GitHub Actions is disabled.
- For risky releases, a protected environment or manual approval is needed
  **in addition to** the VPS preflight and backup/compatibility checks.
  A GitHub UI approval alone must not bypass the VPS gate.
- This PR does not change production infrastructure, create backups, apply
  migrations, pause cron, or alter branch-protection settings.
