# 03 — Legal and Corporate

Separate verified code facts from proposals. This is not legal advice.

## Current seller identity — FACT in application code

Source: `src/lib/legal-seller.ts`, terms/privacy copy, `seller-disclosure.tsx`.

| Field | Value in code |
| --- | --- |
| Legal name | Hộ kinh doanh Sister Flower |
| English gloss | Household business Sister Flower |
| Entity kind | `household` |
| Trade name | Sisters Flowers |
| Tax code (MST) | `044192008767` |
| Registered address | Da Lat studio address |
| Disclosure basis | Vietnam e-commerce disclosure (Decree 52 / online.gov.vn), as commented in code |
| Registration number / date / issuer | Not filled (`registration` commented out) — UNKNOWN |
| MOIT blue badge | Unset until issued — MISSING |

Terms state the seller identity and that studios in Da Nang and Da Lat fulfil orders under this seller.

## TNHH Sisters Flowers

`docs/google-merchant-feed.md` instructs: do **not** rename the legal entity in code or Merchant verification until **TNHH Sisters Flowers** is officially registered, because inventing the company name creates misrepresentation risk.

Actual registry status of a TNHH: **UNKNOWN**. Do not treat the planned name as current legal status.

## Invoicing and tax

- Website receipts are order confirmations, not VAT e-invoices, unless issued separately. FACT in payment policy copy and `src/lib/payments/receipt.ts` (`isLegalEInvoice: false`).
- Licensed e-invoice provider integration: MISSING / future module in payments audit.
- Bank receiving account name is documented as the household business account. Account numbers are intentionally omitted here.
- Tax filing process, VAT rate application, and accounting system: UNKNOWN.

## Policies present as pages

| Page | Route | Status |
| --- | --- | --- |
| Terms | `/[locale]/terms` | IMPLEMENTED |
| Privacy | `/[locale]/privacy` | IMPLEMENTED |
| Payment policy | `/[locale]/payment-policy` | IMPLEMENTED |
| Return policy | `/[locale]/return-policy` | IMPLEMENTED |
| Delivery | `/[locale]/delivery` | IMPLEMENTED |

Returns copy (English): no returns, exchanges, or refunds once an order is confirmed, with a studio-error remedy for wrong or damaged delivery. FACT from earlier copy review; live page text was not fully quoted in this pass.

Governing law copy: laws of Vietnam; MOIT notification when required.

## Intellectual property

Brand assets live under `public/brand` and `brand/`. Ownership registration of trademarks: UNKNOWN.

## Google verification dependencies

- Merchant verification is documented against the HKD Da Lat identity, not Da Nang as HQ.
- Da Nang GBP is documented as suspended due to missing documents (`local-inventory.ts`, merchant doc).
- Search Console property ownership: UNKNOWN.

## Legal and operational risks

| Risk | Severity | Notes |
| --- | --- | --- |
| Incomplete household registration disclosure | Medium | Certificate fields empty |
| Premature TNHH naming | High if done | Docs already warn |
| Receipts mistaken for e-invoices | Medium | Code labels them non-legal |
| GBP suspension limiting local inventory | Medium | Da Nang store inactive |
| Policy pages not lawyer-reviewed in repo | UNKNOWN | No review record found |

## Historical vs current

Older README describes a Da Lat-only shop. Current legal disclosure covers both studios under the Da Lat HKD. Treat README as outdated for legal geography.
