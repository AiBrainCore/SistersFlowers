# Guest reviews on the homepage

## Daily Google sync (not live per pageview)

Reviews are **not** fetched on every homepage load. A cron job calls Places API **once per studio per day** (~2 requests), stores the result in Postgres (`GooglePlaceSnapshot`), and the homepage reads only from the DB.

| What | Source |
| --- | --- |
| Badge rating + count | `GooglePlaceSnapshot.rating` / `reviewCount` |
| Quote cards (3/day, seeded random) | 5★ quotes cached in `reviewsJson` (up to 5 from Places) |
| Fallback | Curated `STUDIO_GOOGLE_PROFILES` + `GUEST_REVIEW_POOL` if never synced |

### Cost

Places Details is paid, but **~2 calls/day** is cents/month — not a live API on each visitor. Cron skips if the snapshot is &lt; 20h old (`?force=1` overrides).

### Enable

1. Google Cloud → enable **Places API (New)**.
2. API key → Places API (New); prefer VPS IP restriction.
3. VPS `.env`:

```bash
GOOGLE_PLACES_API_KEY=…
CRON_SECRET=…   # already used by /api/cron/notifications
```

4. After deploy (migrate creates `GooglePlaceSnapshot`), run once:

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  "https://sistersflowers.vn/api/cron/google-reviews?force=1"
```

5. Schedule daily (example crontab on the VPS):

```cron
15 2 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://sistersflowers.vn/api/cron/google-reviews >/dev/null
```

(02:15 Asia/Saigon ≈ adjust for the server’s TZ; UTC servers often use `15 19 * * *`.)

## Do we translate quotes?

**No.** Quotes stay in the guest’s language. Only section chrome is i18n.

## Write a review

No on-site form — CTAs open Google `writereview` for each Place ID. Never fuzzy-search the brand name on Maps (wrong shops).

## Place IDs

| City | Place ID | Maps ftid |
| --- | --- | --- |
| **Da Lat** | `ChIJD3G8K7YTcTERRCQM8wSngQc` | `0x317113b62bbc710f:0x781a704f30c2444` |
| **Da Nang** | `ChIJR3OPOi4ZQjERSv5_hslH2oQ` | `0x3142192e3a8f7347:0x84da47c9867ffe4a` |
