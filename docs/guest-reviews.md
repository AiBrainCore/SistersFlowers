# Guest reviews on the homepage

## Daily sync with OpenAI (no Google Places API)

Once a day, cron asks **OpenAI** (existing `OPENAI_API_KEY` + web search) to look up the live Google Maps listings, then stores:

- rating + review count
- up to five verbatim 5★ quotes

in Postgres (`GooglePlaceSnapshot`). The homepage **only reads the DB** and shows **3 seeded-random** quotes. No Google Places billing.

| Piece | Role |
| --- | --- |
| `GET/POST /api/cron/google-reviews` | Daily sync (Bearer `CRON_SECRET`) |
| `GooglePlaceSnapshot` | Cached counts + quotes |
| `GUEST_REVIEW_POOL` / `STUDIO_GOOGLE_PROFILES` | Fallback if never synced |

Sync skips when snapshots are &lt; 20h old (`?force=1` forces refresh).

### VPS setup

```bash
# already used for catalog AI
OPENAI_API_KEY=…
# optional override (default gpt-4.1-mini)
# OPENAI_REVIEWS_MODEL=gpt-4.1-mini
CRON_SECRET=…
```

After deploy:

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  'https://sistersflowers.vn/api/cron/google-reviews?force=1'
```

Crontab example (once daily):

```cron
15 2 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://sistersflowers.vn/api/cron/google-reviews >/dev/null
```

## Quotes language

Never machine-translate guest quotes. Only section chrome is i18n.

## Place IDs (for CTAs + sync prompts)

| City | Place ID |
| --- | --- |
| Da Lat | `ChIJD3G8K7YTcTERRCQM8wSngQc` |
| Da Nang | `ChIJR3OPOi4ZQjERSv5_hslH2oQ` |

Writereview: `https://search.google.com/local/writereview?placeid=<Place ID>`
