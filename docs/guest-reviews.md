# Guest reviews on the homepage

## Daily sync with OpenAI (no Google Places API)

Once a day, cron asks **OpenAI** (existing `OPENAI_API_KEY` + web search) to look up the live Google Maps listings, then stores:

- rating + review count

in Postgres (`GooglePlaceSnapshot`). Review quotes always come from the verified `GUEST_REVIEW_POOL` in `src/lib/guest-reviews.ts`, and the homepage shows **the 3 newest**. Add new quotes there by hand. No Google Places billing.

| Piece | Role |
| --- | --- |
| `GET/POST /api/cron/google-reviews` | Daily sync (Bearer `CRON_SECRET`) |
| `GooglePlaceSnapshot` | Cached rating + review count |
| `GUEST_REVIEW_POOL` | Verified quotes shown on the site |
| `STUDIO_GOOGLE_PROFILES` | Place IDs and fallback rating/count |

Sync skips when snapshots are &lt; 20h old (`?force=1` forces refresh).

### VPS setup (one command from Mac)

Cloud agents cannot SSH to Superdata (`:22` firewalled). From a Mac that can:

```bash
bash scripts/mac-enable-google-reviews-cron.sh
```

That script will:

1. Generate `CRON_SECRET` in VPS `.env` if missing (keeps existing)
2. Confirm `OPENAI_API_KEY` is present (same key as catalog AI)
3. Install `/etc/cron.d/sisters-flowers-google-reviews` (daily **02:15 UTC**)
4. Restart the app and run one forced sync

On the VPS directly (VNC):

```bash
bash /var/www/sisters-flowers/scripts/enable-google-reviews-cron.sh --force-sync
```

Manual sync later:

```bash
bash /var/www/sisters-flowers/scripts/run-google-reviews-cron.sh force
```

Optional env:

```bash
# already used for catalog AI
OPENAI_API_KEY=…
# optional override (default gpt-6-luna)
# OPENAI_REVIEWS_MODEL=gpt-6-luna
```
## Quotes language

Never machine-translate guest quotes. Only section chrome is i18n.

## Place IDs (for CTAs + sync prompts)

| City | Place ID |
| --- | --- |
| Da Lat | `ChIJD3G8K7YTcTERRCQM8wSngQc` |
| Da Nang | `ChIJR3OPOi4ZQjERSv5_hslH2oQ` |

Writereview: `https://search.google.com/local/writereview?placeid=<Place ID>`
