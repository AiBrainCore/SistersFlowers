# Product Ru / Ko / Zh copy

Offline catalog translations for the five-locale storefront.

| File | Purpose |
|------|---------|
| `source-en-vi.json` | Scraped EN+VI name/blurb/story/SEO from live shop pages |
| `chunks/*-en.json` | Split EN payloads for batch translation |
| `chunks/*-ru-ko-zh.json` | Per-chunk Ru/Ko/Zh translations |
| `translations-ru-ko-zh.json` | Merged apply payload (all products) |

## Apply to Supabase

Needs `DATABASE_URL` (and a prior `prisma migrate deploy` for the Ru/Ko/Zh columns).

```bash
TRANSLATE_DRY_RUN=1 npm run catalog:apply-locales
TRANSLATE_APPLY=1 npm run catalog:apply-locales
```

Optional live OpenAI backfill (DB → OpenAI → DB):

```bash
TRANSLATE_APPLY=1 TRANSLATE_ONLY=products npm run catalog:translate-five
```
