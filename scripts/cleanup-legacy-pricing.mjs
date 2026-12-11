#!/usr/bin/env node
/**
 * Phase 4 legacy price cleanup — superseded by Phase 4B column DROP
 * (migration 20261211120000_drop_legacy_price_columns).
 *
 * City override + Product.compareAt* / priceGrand columns are gone.
 * Sale strikethrough now comes from Promotions only.
 *
 * This script is a no-op kept so old Mac/docs commands do not crash.
 */
console.log(
  "cleanup-legacy-pricing: nothing to do — legacy price columns were dropped in Phase 4B.",
);
process.exit(0);
