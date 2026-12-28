# Catalog AI intelligence

Transforms placeholder bouquet names into bilingual, filterable, SEO-ready products using one vision pass per image.

## Already in place (do not rebuild)

- S / M / L / **Grand** size prices × city (admin + PDP + cart)
- VI/EN global language switcher
- City switcher (Da Lat / Da Nang)
- Occasion categories, search, accent/style filters
- Supabase Storage catalog images

## What this adds

| Piece | Role |
| --- | --- |
| `CatalogAttribute` | Flower / colour / style / arrangement taxonomy |
| `ProductAttribute` | Product ↔ attribute links (filters) |
| `ProductAnalysis` | Cached vision JSON + image hash |
| Product SEO fields | `seoTitle*`, `seoDescription*`, `imageAlt*` |
| `contentSource` / `contentLocked` | Manual edits win over AI |
| Enrichment job | Batch progress + rough cost |

## Commands

```bash
npx prisma migrate deploy
npm run catalog:seed-attributes

# Dry-run 3 products (needs OPENAI_API_KEY)
ENRICH_DRY_RUN=1 ENRICH_LIMIT=3 npm run catalog:enrich-ai

# Full catalog — write names/SEO only for Bouquet NNN placeholders
ENRICH_APPLY=1 npm run catalog:enrich-ai
```

Put the key in `secrets/openai.env` (see `secrets/openai.env.example`). The default model is `gpt-6-luna` with reasoning disabled.

## Automatic queue for new products

Products created in admin or by a new folder import are enrolled in `CatalogAiState`. Products that existed before this queue are not enrolled and are left unchanged.

1. Admin stores the photo in the Supabase Storage `catalog` bucket as a matching WebP and JPEG pair.
2. The queue analyzes that photo with a strict JSON schema limited to the catalog taxonomy and validates the answer again in code.
3. It fills attribute groups and occasions that staff left empty.
4. It writes missing English and Vietnamese copy and SEO fields, then translates them into Russian, Korean, and Chinese.
5. The Merchant feed reads the saved result on its next request.

Staff text and staff attribute choices always win. AI refreshes only fields it wrote itself, and only when their source changed. Editing an attribute group or the occasions in admin makes that group a staff choice.

`/api/cron/catalog-queue` and a product save start processing. Each product is held by a 10-minute lease, so two workers cannot process it at once and interrupted work is picked up again. A failure retries after 15 minutes and then after 1 hour. After 3 attempts the product stops, and admin shows the reason with a retry button.

Spending is limited per Vietnam calendar day by `CATALOG_AI_DAILY_BUDGET_USD` (default 1) and `CATALOG_AI_DAILY_REQUEST_LIMIT` (default 400). Authentication, quota, and unavailable-model errors pause the whole queue for an hour, and rate limits pause it for 5 minutes. A pause does not use up product attempts.

Replacing the photo of an older product refreshes only its image analysis.

## Keyword research note

`src/lib/catalog-ai/keywords.ts` holds **market terminology** for Vietnamese florist SERPs (Da Nang / Da Lat). It is **not** Keyword Planner volume data. Do not claim “top searched” without verified metrics.

## Size variants

Keep existing **Grand** (not a separate XL product). Optional qualitative `sizeNote*` fields exist; never invent stem counts from photos.

## Publication policy

- Enrichment with `ENRICH_APPLY=0` stores analysis + attributes only (`aiStatus=ready`).
- `ENRICH_APPLY=1` updates copy for unlocked placeholders (`contentSource=ai`).
- Admin save always sets `contentSource=manual`.
- Locked products are never overwritten.
- Google Merchant reads the saved attributes and analysis through `src/lib/google-merchant/product-facts.ts`. A later feed request uses the new facts. Changing a color does not by itself re-run image analysis. AI attributes keep the analysis confidence, capped below 1. Staff-chosen attributes store confidence 1 and take priority.
- Vision runs only when the image hash changed or analysis is missing. Locked products are skipped. Feed generation itself does not call a paid model.

## Live gpt-6-luna check (needs approval)

`scripts/check-catalog-ai.ts` sends the same three requests the queue uses and prints the validated result. It writes nothing to the database.

```bash
npx tsx scripts/check-catalog-ai.ts <photo-url>
```
