# Workshops / Events

Admin: `/admin/workshops`  
Public: `/[locale]/workshops` and `/[locale]/workshops/[slug]`  
First event slug (QR / hotel booklet): `christmas-in-bloom-2026`  
→ VI `https://sistersflowers.vn/vi/workshops/christmas-in-bloom-2026`  
→ EN `https://sistersflowers.vn/en/workshops/christmas-in-bloom-2026`

Banner assets:

- **Page 1 (per event):** `public/workshops/<slug>/banner-workshop.*` — swap when the workshop changes  
- **Page 2 (shared city promo):** `public/workshops/shared/banner-danang.*` and `banner-dalat.*`  
- **Certificate (shared blank):** `public/workshops/shared/certificate-a4.*` — print / fill after the workshop ends

Christmas in Bloom currently uses workshop page 1 + Da Nang page 2.

Past in-shop example (archive / SEO that we host workshops at the studio):

- Slug: `christmas-mini-tree-danang-studio-2026` (status `past`)
- Venue: Sisters Flowers Da Nang — 53 Lương Nhữ Hộc
- Banner: `public/workshops/christmas-mini-tree-danang-studio-2026/banner-workshop.*` (+ alt variant)

Seed / refresh content + customer prices (no partner cost secrets):

```bash
node scripts/seed-workshop-christmas.mjs
node scripts/seed-workshop-studio-past.mjs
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
