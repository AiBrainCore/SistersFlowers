# VIETMAP API usage audit

Date: 2026-12-22. Source: current `main` after the city-match fix, plus production `DeliveryApiUsage` and the owner's VIETMAP console snapshot.

## What the owner saw

During testing the VIETMAP console showed 45 transactions:

- Autocomplete: 21
- Place: 24
- Route: 0
- Other APIs: 0

## What the Sisters Flowers counters show

Production rows for 2026-12-21, read after later quote checks:

- autocomplete: 32 ok, 0 error
- place: 43 ok, 0 error
- route: 17 ok, 0 error

These internal counters are not the same view as the VIETMAP console. They do show the same shape: Place calls exceed Autocomplete calls, and Route calls appear only after quotes started succeeding.

## Where the code calls VIETMAP

- `POST /api/delivery/autocomplete` calls Autocomplete v4.
- `POST /api/delivery/quote` calls Place v4 for a selected `refId`, or Reverse v4 for GPS, then Route v4.
- `POST /api/delivery/reprice` does not call VIETMAP. A cart change reuses the saved distance.
- Checkout does not call VIETMAP on open.
- Pickup does not mount the address search, so it makes 0 VIETMAP calls.
- Unit tests use fixtures. CI does not set a live-test flag.

## Why Place exceeded Autocomplete

Official Autocomplete v4 results include `ref_id`, `display`, and administrative boundaries. They do not include `lat`/`lng`. Place v4 is required once after the customer selects a suggestion.

The quote route calls Place before the city check and before Route. While city matching rejected `Đà Nẵng` and `Đà Lạt`, each selection still consumed one Place transaction and never reached Route. That matches the console snapshot of Place 24, Autocomplete 21, Route 0.

A second waste is in the address field: choosing a suggestion writes the full address into the input, and the search effect treats that as new typing, so it schedules another Autocomplete call.

The code has no retry loop. Failed VIETMAP calls are not retried automatically.

## What this change does

- Search starts at 5 meaningful characters, after 800 ms, and skips unchanged normalized text.
- Choosing a suggestion does not start another search.
- Identical Autocomplete, Place, and Route calls reuse a short in-memory cache. VIETMAP docs say to call Place once on selection and to store coordinates for reuse.
- Cart changes still reprice from the saved distance.
- The daily request limit stops new VIETMAP calls without inventing a fee.
- Pricing rules are unchanged.
