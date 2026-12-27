# Visual duplicate cleanup — price review list

**Policy:** keep the “base” product (prefer slug without `-2`, else lower `img-NNNN`). First **unpublish** the duplicate (safe / reversible). After studio confirms the list, **hard-delete** drops so they no longer clutter admin “All”.

Review prices on the **kept** links below — especially rows marked **PRICE CHECK** (duplicate had a different / higher price).

```bash
cd /Users/Work/SistersFlowers

# 1) unpublish (already done in prod)
node scripts/unpublish-visual-duplicates.mjs
UNPUBLISH_VISUAL_DUPES_APPLY=1 node scripts/unpublish-visual-duplicates.mjs

# 2) hard-delete from DB (removes Product row)
node scripts/delete-visual-duplicates.mjs
DELETE_VISUAL_DUPES_APPLY=1 node scripts/delete-visual-duplicates.mjs
```

**Historical cleanup:** the 12 duplicate-specific 308 mappings were retired on 2026-12-26. Removed/unpublished products now use the normal storefront lookup (404 when absent); surviving product URLs are unchanged. The mapping below is retained only as historical catalog evidence. Do not rerun deletion scripts without separate approval.

---

## Kept products (open these to fix price if needed)

### PRICE CHECK (duplicate price differed)

1. https://sistersflowers.vn/en/shop/basket-img-0950 — keep **₫1,500,000** · drop was ₫1,850,000 (`basket-img-0950-2`)
2. https://sistersflowers.vn/en/shop/basket-img-1032 — keep **₫600,000** · drop was ₫650,000 (`basket-img-1049`)
3. https://sistersflowers.vn/en/shop/bouquet-img-1289 — keep **₫450,000** · drop was ₫550,000 (`bouquet-img-8873`)
4. https://sistersflowers.vn/en/shop/bouquet-img-1298 — keep **₫450,000** · drop was ₫850,000 (`bouquet-img-8330`)
5. https://sistersflowers.vn/en/shop/bouquet-img-1305 — keep **₫450,000** · drop was ₫550,000 (`bouquet-img-8241`)

### Same price on both sides

6. https://sistersflowers.vn/en/shop/basket-img-0978 — ₫600,000
7. https://sistersflowers.vn/en/shop/bouquet-img-1290 — ₫450,000
8. https://sistersflowers.vn/en/shop/bouquet-img-1327 — ₫450,000
9. https://sistersflowers.vn/en/shop/stand-congrats-img-8691 — ₫1,000,000
10. https://sistersflowers.vn/en/shop/stand-funeral-img-1825 — ₫1,000,000
11. https://sistersflowers.vn/en/shop/stand-funeral-img-1829 — ₫1,000,000
12. https://sistersflowers.vn/en/shop/stand-funeral-img-1839 — ₫1,000,000

---

## Historical duplicate pairs (drops unpublished)

| Drop | → Keep |
|------|--------|
| `basket-img-0950-2` | `basket-img-0950` |
| `basket-img-6177` | `basket-img-0978` |
| `basket-img-1049` | `basket-img-1032` |
| `bouquet-img-8873` | `bouquet-img-1289` |
| `bouquet-img-8755` | `bouquet-img-1290` |
| `bouquet-img-8330` | `bouquet-img-1298` |
| `bouquet-img-8241` | `bouquet-img-1305` |
| `bouquet-img-6112` | `bouquet-img-1327` |
| `stand-congrats-img-9047` | `stand-congrats-img-8691` |
| `stand-funeral-img-1831` | `stand-funeral-img-1825` |
| `stand-funeral-img-1830` | `stand-funeral-img-1829` |
| `stand-funeral-img-1857` | `stand-funeral-img-1839` |

Prices snapshot at plan time (2026-12-10). Studio should confirm the five PRICE CHECK rows.
