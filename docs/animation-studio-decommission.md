# Animation Studio decommission

This change retires Sisters Flowers Animation Studio from the running application. It does not drop historical database tables, migrations, production rows, media files, buckets, or server secrets.

Ivory the marketing character and Ivory the shop customer assistant are separate from Animation Studio and stay in place.

Original marketing source data is kept in the private archive `archive/marketing/ivory/`: `CHARACTER_VISUAL_TRAITS`, `IVORY_CREATIVE_PACKAGE`, the sheet 03 design lock, and `ivory-s01e01-v17-source-inventory.json`. Those files are not imported by the running app.

## Kept on purpose

- Prisma `Anim*` models and historical animation migrations
- Production Animation Studio rows and stored media
- Server env and secret files such as `ANIMATION_SECRETS_KEY`
- Ivory shop assistant: `src/features/ivory`, `/admin/ivory`, `/api/ivory`, storefront Ivory UI
- Shop catalog, checkout, orders, payments, Journal, GA4/GTM, Merchant feed, IndexNow

## Phase 03: database retirement gate (2027-01-01)

**Blocked: do not remove `Anim*` from `prisma/schema.prisma`, generate a DROP migration, delete historical migrations, or delete private media/secrets.** This phase is a read-only audit and a code-only regression guard. `npm run build` runs `prisma migrate deploy` and seed, so even a seemingly harmless schema/migration commit could change production on the next deployment. No production write or build was run here.

Evidence from the Singapore Supabase project `vztzjqodazcolxfcljsf` (read-only SQL against `public` catalog and `COUNT(*)`, **no private row contents read**):

- All **40** `Anim*` tables in the Prisma schema exist in production. Exact counts total **59 rows**: `AnimEpisode` 20; `AnimJobEvent` 8; `AnimAsset` 7; `AnimCharacter` 5; `AnimCharacterReference` 5; `AnimBudgetWindow` 3; `AnimProviderAssetGrant` 2; and one each in `AnimStudioSetting`, `AnimSeries`, `AnimSeason`, `AnimApproval`, `AnimJob`, `AnimBudgetReservation`, `AnimMediaRequest`, `AnimPilotPermit`, `AnimProviderSecret`. The other 24 tables are empty. These counts are a snapshot, not an archive.
- No production FK crosses from an `Anim*` table to a non-`Anim*` table or vice versa; no dependent non-animation views/materialized views were found by the catalog query. The Prisma relations within the animation domain use cascading deletes in several places. Absence of cross-domain FKs does **not** prove absence of application, ad-hoc SQL, or media dependencies.
- `AnimAsset` declares 7 files totaling 4,004,268 bytes in metadata, but the file bytes were **not** checked. Architecture documentation says private assets are stored on server disk at `ANIMATION_STUDIO_STORAGE_DIR` or `.data/animation-studio`, not in Supabase Storage. Production has only the public `catalog` bucket; its 1,371 objects are **not** an Animation Studio backup. The Git archive under `archive/marketing/ivory/private/` preserves selected marketing source files only, not the database or all private media.
- There is one `AnimProviderSecret` row. Do not copy its encrypted contents into reports or Git; restoring it may require the server-side encryption key. Keep `ANIMATION_SECRETS_KEY` and other server-only credentials in place, securely managed outside Git.
- The runtime routes, worker and studio feature directory have already been removed on main; the shop's `src/features/ivory`, `/admin/ivory`, catalog media, and other AI features remain independent. Historical animation migrations remain in `prisma/migrations/`.

Before any **separately approved** destructive change:

1. Inventory all 40 tables and current counts again; audit code, cron/jobs, deployments, raw SQL, and any external consumers for references, including `AnimAsset` IDs stored as string fields. Check all active hosts for `ANIMATION_STUDIO_STORAGE_DIR`, `.data/animation-studio`, related media, and server-side secrets; determine whether older backups/hosts contain additional assets.
2. Obtain a dated database backup **including schema and data** with recorded location, retention, integrity check and access owner. A schema-only `supabase db dump` is insufficient. Verify the backup's actual availability; this audit could not inspect the project's backup plan, backup jobs, or PITR restore points.
3. Archive the private media bytes separately, with a manifest mapping each asset `storageKey` to size and SHA-256; verify all 7 current records against files and the archived copy (and inspect for unreferenced media). Preserve permissions and encryption-key recovery. Supabase database backups copy at most Storage metadata, not Storage objects, and these animation files are documented as local server files.
4. Restore the database into an **isolated** non-production environment, restore the media and required secrets separately, and verify row counts, representative authenticated media retrieval, SHA-256 values, and recovery of the encrypted credential without logging its value. Disable outbound jobs/webhooks on the restore first; physical clones may activate extensions such as `pg_cron` or `pg_net` automatically. Record the successful restoration evidence and rollback procedure before proposing any DROP migration.
5. Only after explicit owner approval, review a separately scoped schema change and its generated SQL against the verified archive. Keep historical migrations and do not touch Ivory, catalog media, or other AI.

References: [Supabase backups](https://supabase.com/docs/guides/platform/backups), [restore to a new project](https://supabase.com/docs/guides/platform/clone-project), [Prisma migration customization](https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations). This gate intentionally does not assert that a backup or restore exists.

## After merge and deploy

Do not run these steps until Albert approves the production deploy.

1. Confirm `/admin/animation` is gone from the admin menu and Ivory admin remains.
2. Confirm `/{locale}/series` and `/video-sitemap.xml` return 404, and `/sitemap.xml` no longer lists `/series` URLs.
3. If a production process still runs `npm run animation:worker`, stop that process. The script is removed from this repository.
4. Leave ffmpeg, animation storage, and animation secrets in place until a later approved cleanup.
5. Rollback is a revert of this pull request. Database rows and media were not deleted, so the previous application can serve the studio again after revert.
