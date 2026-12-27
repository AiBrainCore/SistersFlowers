# 13 — Studio and Physical Operations

Software evidence only. Floor procedures not observed.

## Order production

1. Shop order arrives unpaid / awaiting payment.
2. Customer pays VietQR.
3. Staff confirms payment in admin.
4. Florist prepares bouquet. Checklist model exists (`FulfillmentChecklist`).
5. Staff may attach finished-order photos (`studio-order-photos.ts`).
6. Delivery is arranged manually; status labels include courier requested (Grab).
7. Pickup orders skip courier fee.

Studio-created orders can start from phone, Zalo, or walk-in, with manual prices and deposit/cash/COD recording.

## Florist responsibilities

Inferred from admin roles: florists work orders, customers, and inquiries for their city scope. Catalog, pricing, and promotions are manager+. This is software authorization, not a written HR policy.

## Pickup and delivery

- Customer chooses delivery or pickup at checkout.
- Delivery fee depends on city settings and distance; some zones are quote-only.
- Staff records Grab booking reference and actual cost separately from the customer fee.
- GrabExpress API: MISSING, intentionally deferred.

## Suppliers, inventory, purchasing, waste

No inventory quantity, supplier, purchase order, or waste module was found. Product availability is boolean per city, not stock counts. UNKNOWN operational practice outside software.

## Printing

- Brother DCP-T430W.
- Long cards 210 × 600 mm, two Legal-size PDF passes.
- Calibration stored in `CardPrintProfile`.
- Print from office computer; no cloud raw printing.
- Physical registration quality: UNVERIFIED.
- Docs: `docs/CARD_PRINT.md`.

## Gift cards and packaging

Handwritten card is an add-on. Print templates live under `public/cards`. Packaging standards: UNKNOWN.

## Workshops

Workshops have sessions, capacity, packages, QR, certificates flags, and partner venues (example: SALA Apartment). Registration creates an order with `source=workshop`.

## Corporate events

Wedding and hotel pages collect inquiries. No event production planner was found.

## Bottlenecks visible in software

- Manual payment confirmation.
- Manual Grab booking.
- Manual delivery quote for some zones.
- Confirm Da Nang local inventory processing in Merchant Center (GBP restored on 27 December 2026).
- Single VPS deploy window during restart.
- Printer calibration depends on physical paper checks.

## Hours

Studio opening hours: UNKNOWN in searched sources.
