# 03 — Legal and Corporate

Separate verified code facts from proposals. This is not legal advice.

## Current seller identity — FACT in application code (after TNHH certificate)

Source: `src/lib/legal-seller.ts`, terms/privacy copy, `seller-disclosure.tsx`.

| Field | Value in code |
| --- | --- |
| Legal name | CÔNG TY TNHH SISTERS FLOWERS |
| Entity kind | `company` (Công ty TNHH hai thành viên trở lên) |
| Trade name | Sisters Flowers |
| Tax / enterprise code (MST) | `0402369164` |
| Registered HQ | 53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng |
| Registration date | 2026-12-16 |
| Disclosure basis | Vietnam e-commerce disclosure (Decree 52 / online.gov.vn) |
| MOIT blue badge | Unset until issued — MISSING |
| Former HKD | Hộ kinh doanh Sister Flower, MST `044192008767` — historical only |

Shareholder names, personal IDs, residential addresses, and capital shares are **not** published.

Physical studios remain:
- Da Nang: 53 Lương Nhữ Hộc, Hòa Cường (also the registered HQ street)
- Da Lat: 27T Đường Thi Sách, Cam Ly — fulfilment studio, not HQ

## Invoicing and tax

- Website receipts are order confirmations, not VAT e-invoices, unless issued separately.
- Bank / VietQR beneficiary was documented against the former household business. Updating the website MST does **not** change the receiving account. Owner must verify the bank account name independently.
- Tax filing process after TNHH: UNKNOWN in this repo.

## Policies present as pages

| Page | Route | Status |
| --- | --- | --- |
| Terms | `/[locale]/terms` | IMPLEMENTED |
| Privacy | `/[locale]/privacy` | IMPLEMENTED |
| Payment policy | `/[locale]/payment-policy` | IMPLEMENTED |
| Return policy | `/[locale]/return-policy` | IMPLEMENTED |
| Delivery | `/[locale]/delivery` | IMPLEMENTED |

## External accounts still requiring owner verification

Google Business Profile, Merchant Center, Search Console, online.gov.vn, bank/VietQR, invoice provider, email signatures. This repo change does not update those accounts.

See `docs/legal/TNHH_IDENTITY_UPDATE_REPORT.md`.
