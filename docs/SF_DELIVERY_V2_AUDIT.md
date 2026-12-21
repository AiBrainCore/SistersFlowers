# Sisters Flowers Delivery Engine V2 — audit

Audit date: 2026-12-21. Source: `main` at `f6cdc5a` plus this branch. Production was inspected read-only. No production migration or deploy was performed.

## What is used now

- Checkout asks the customer to pick a `DeliveryZone`. The zone stores an approximate kilometre value. The customer does not enter a verified map address.
- `src/lib/delivery.ts` turns that kilometre into a fee with a city ladder in `DeliverySettings`.
- Da Nang and Da Lat use different ladders. The live delivery page also prints a second band table that does not match the zone card prices.
- Da Nang free delivery from PR #413: flower subtotal at least 2,000,000 VND and zone distance at most 3 km. Da Lat has no free-delivery threshold.
- `resolveCheckoutDelivery` in `src/lib/checkout-delivery.ts` recomputes the fee on the server from city, zone, or km. The client fee is not trusted.
- `submitOrderAction` reprices products, then sets `Order.deliveryFee`, `Order.deliveryKm`, `Order.zone`, and `Order.deliveryTotal`.
- Payment intents use the stored order total. Pickup fee is 0.
- `DeliveryBooking` stores customer fee versus actual courier cost. That model stays.
- Public `/[locale]/delivery` renders zone cards and the older band guide.
- Product JSON-LD `OfferShippingDetails` uses `defaultDeliveryConfig.baseFee` and `midFee` from Da Lat defaults, not the live city fee.
- Merchant feed does not send a shipping price (`GoogleMerchantSetting.shippingFlatVnd` is null).

## Duplicates

- Zone card prices and the lower kilometre band table describe different fees on the same page.
- Da Nang and Da Lat each have their own `DeliverySettings` row, plus a leftover `default` row.
- Free-delivery copy is hardcoded in five locale files as 2,000,000 VND and 3 km.

## What V2 extends

- `Branch` gets coordinates and a confirmation timestamp. Existing addresses stay.
- `Order` gets a delivery snapshot: metres, pricing version, provider, quote time, coordinates.
- `DeliveryBooking` stays the courier-cost record.
- Checkout, cart, delivery page, terms, and admin read one pricing function.

## What changes

- When `DELIVERY_ENGINE_V2_ENABLED=true`, checkout uses address search, VIETMAP route distance, and the new fee rules.
- When the flag is false, the current zone checkout stays the live path.
- Admin delivery gains policy, branch coordinates, API status, simulator, and usage counts.

## What becomes unused on the V2 customer path

- Zone cards and manual kilometre choice.
- The old band table on the public delivery page.
- The Da Nang-only 2,000,000 VND / 3 km rule, once V2 is activated.

`DeliveryZone` rows and historical order zone text stay. The model is not dropped in this change.

## Data to keep

- Historical `Order.deliveryFee`, `deliveryKm`, `zone`, and totals.
- `DeliveryBooking` customer fee and actual cost.
- Current zone rows for rollback while the flag is off.

## Migrations

Additive only:

- Branch coordinate fields.
- Order delivery snapshot fields.
- `DeliveryEngineSettings` policy row.
- `DeliveryApiUsage` daily counters.

No production migration in this task.

## Payment impact

- V2 must create a server quote before payment.
- A missing or expired quote must not become a 0 fee.
- A changed fee must return the existing `delivery_fee_adjusted` confirmation path.
- Pickup stays fee 0 and does not call VIETMAP.

## VIETMAP facts checked

Official docs:

- Autocomplete v4: `GET https://maps.vietmap.vn/api/autocomplete/v4`, `apikey`, `text`, optional `focus=lat,lng`, `display_type=5`.
- Place v4: `GET https://maps.vietmap.vn/api/place/v4`, `refid` verbatim. Response includes `lat`, `lng`, `display`, `city`.
- Reverse v4: `GET https://maps.vietmap.vn/api/reverse/v4`, `lat`, `lng`.
- Route v4: `GET https://maps.vietmap.vn/api/route/v4`, repeated `point=lat,lng`, required `vehicle`. `motorcycle` is supported. `paths[].distance` is metres.

The services key stays on the server. `VIETMAP_API_KEY` is not set in this environment, so live address tests were not run.

## Blockers before production activation

- Owner confirmation of the 5,000 VND extra-kilometre fee.
- Owner confirmation of maximum delivery distance.
- Confirmed coordinates for both studios.
- A production VIETMAP key that is not the trial key.
- Real address tests in both cities.
- Owner permission to turn the flag on.
