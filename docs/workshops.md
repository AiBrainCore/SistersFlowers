# Workshops / Events

Admin: `/admin/workshops`  
Public: `/[locale]/workshops` and `/[locale]/workshops/[slug]`  
First event slug (QR / hotel booklet): `christmas-in-bloom-2026`  
→ VI `https://sistersflowers.vn/vi/workshops/christmas-in-bloom-2026`  
→ EN `https://sistersflowers.vn/en/workshops/christmas-in-bloom-2026`

Banner assets: `public/workshops/christmas-in-bloom-2026/` (workshop + studio sides).

Seed / refresh content + customer prices (no partner cost secrets):

```bash
node scripts/seed-workshop-christmas.mjs
```

## Status

- `draft` / `hidden` — not listed publicly (detail URL may show a draft notice for QR smoke tests)
- `open` — registration open
- `sold_out` / `closed` — listed, registration blocked
- `past` / `archived` — archive list

## Capacity

Seats = adults + children (physical headcount). Holds expire after 15 minutes if unpaid.

## Payments

Registration creates a shop `Order` (`source=workshop`) and attempts VietQR `PaymentIntent` when a live payment account is configured. Staff “Confirm paid” advances the linked `WorkshopRegistration` to `confirmed`.

<!-- rebuild nudge 202611301204 -->
