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

## After merge and deploy

Do not run these steps until Albert approves the production deploy.

1. Confirm `/admin/animation` is gone from the admin menu and Ivory admin remains.
2. Confirm `/{locale}/series` and `/video-sitemap.xml` return 404, and `/sitemap.xml` no longer lists `/series` URLs.
3. If a production process still runs `npm run animation:worker`, stop that process. The script is removed from this repository.
4. Leave ffmpeg, animation storage, and animation secrets in place until a later approved cleanup.
5. Rollback is a revert of this pull request. Database rows and media were not deleted, so the previous application can serve the studio again after revert.
