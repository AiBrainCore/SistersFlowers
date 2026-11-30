# Guest reviews on the homepage

## Live Google (preferred)

Homepage badges + quote cards pull from **Google Places API (New) → Place Details** when `GOOGLE_PLACES_API_KEY` (or `GOOGLE_MAPS_API_KEY`) is set on the server:

- `rating` + `userRatingCount` → Da Lat / Da Nang Google badges
- up to 5 `reviews` per place → 5★ quote cards (verbatim)
- results cached ~6 hours (`unstable_cache`, tag `google-reviews`)

Without the key, the site falls back to curated `STUDIO_GOOGLE_PROFILES` counts and `GUEST_REVIEW_POOL` quotes.

### Enable on the VPS

1. Google Cloud → enable **Places API (New)**.
2. Create an API key restricted to Places API (New); prefer IP restrict to the VPS.
3. Add to `/var/www/sisters-flowers/.env`:

```bash
GOOGLE_PLACES_API_KEY=…
```

4. Redeploy / restart `sisters-flowers` so Next picks up the env.

Billing: Place Details Enterprise (+ Atmosphere when requesting `reviews`). Cache keeps traffic low.

## Do we translate quotes?

**No.** A review is what a person wrote. Machine-translating it when the visitor switches EN↔VI can change meaning and looks fake. Only the section chrome (kicker, title, body, CTAs) is localized.

Fallback quotes live in `src/lib/guest-reviews.ts`, not in `src/i18n/messages/*`.

## Where can guests write a review?

There is **no on-site review form**. Homepage CTAs open **Google** only (see listing + `writereview`) for each studio Place ID.

### Never fuzzy-search the brand on Google Maps

Do **not** use links like:

`https://www.google.com/maps/search/?api=1&query=Sisters+Flowers+Da+Nang`

Google may resolve that to a **different flower shop**. Directions use **lat/lng pins** from `STUDIO_CONTACTS`. Ratings / writereview use the studio `placeId`.

## Place IDs

| City | GBP | Place ID | Maps ftid |
| --- | --- | --- | --- |
| **Da Lat** | Sisters Flowers Shop · 27T Đường Thi Sách, Cam Ly | `ChIJD3G8K7YTcTERRCQM8wSngQc` | `0x317113b62bbc710f:0x781a704f30c2444` |
| **Da Nang** | Sisters Flowers Shop · 53 Lương Nhữ Hộc | `ChIJR3OPOi4ZQjERSv5_hslH2oQ` | `0x3142192e3a8f7347:0x84da47c9867ffe4a` |

Writereview:

`https://search.google.com/local/writereview?placeid=<Place ID>`

### Adding / updating a Place ID

1. Open the **correct** Sisters listing in Google Maps (check address + phone).
2. Copy the Place ID (Place ID Finder) or `1s0x…:0x…` ftid from the share URL.
3. Set `placeId` on that city in `STUDIO_GOOGLE_PROFILES` (fallback `rating` / `reviewCount` optional).
4. Keep `STUDIO_CONTACTS` lat/lng aligned with the GBP pin.
