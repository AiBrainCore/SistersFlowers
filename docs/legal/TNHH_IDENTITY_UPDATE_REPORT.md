# TNHH legal identity update

**Branch:** `cursor/tnhh-legal-identity-1ff1`  
**Date:** 2026-12-19 (Asia/Saigon)  
**Status:** Local implementation — no push/PR until Albert approves  
**Source:** Enterprise registration certificate (not committed; shareholder data not published)

## New public seller

| Field | Value |
| --- | --- |
| Legal name | CÔNG TY TNHH SISTERS FLOWERS |
| Entity | Company (`company`) |
| MST / enterprise code | `0402369164` |
| Registered | 2026-12-16 |
| HQ | 53 Lương Nhữ Học, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam |
| Phone | 0327 453 536 |
| Email | info@sistersflowers.vn |
| Website | https://sistersflowers.vn |

Not published: shareholder names, personal IDs, residential addresses, capital shares, certificate images.

## Classification of old references

| Match | Class | Action |
| --- | --- | --- |
| `legal-seller.ts` HKD / MST 044192008767 / Da Lat HQ | current legal seller | replaced with TNHH |
| Terms / privacy / payment i18n | current legal seller | placeholders filled from `LEGAL_SELLER` |
| Footer / seller disclosure | current legal seller | canonical source |
| `llms.txt`, home markdown | current legal seller | updated |
| Da Lat 27T Thi Sách | physical studio | **kept** |
| Da Nang 53 Lương Nhữ **Hộc** | physical studio spelling | corrected to **Học** |
| Da Lat phones 0964 / 0904 | physical studio | **kept** (not global-replaced) |
| `scripts/upsert-dalat-vietinbank.mjs` HKD invoice line | historical payment | **kept** |
| Knowledge-transfer ADR / former HKD notes | historical | marked superseded |

## Changed files (runtime)

- `src/lib/legal-seller.ts` — canonical company identity
- `src/lib/studio-contacts.ts`, `locations.ts`, `prisma/seed.ts` — Da Nang spelling
- `src/i18n/messages/{vi,en,ru,ko,zh}.ts` — policy copy + seller email label
- `src/i18n/dictionaries.ts` — fill `{legalName}` etc.
- `src/components/seller-disclosure.tsx` — email row
- `src/lib/seo.ts` — Organization legalName / taxID / HQ
- `src/app/llms.txt/route.ts`, `public/llms.txt`, `src/lib/home-markdown.ts`
- delivery / reviews fallbacks, workshop seed spelling

## Database-backed content

`ensureNetworkLocations()` upserts branch addresses from seed fallbacks on process start, so after deploy Da Nang `addressVi` should become Học without a manual SQL patch.

Journal / workshop rows already stored in production keep whatever text was published. Re-seed or edit those rows separately if live copy still shows Hộc.

Orders, invoices, receipts, and payment records were **not** rewritten.

## Payment identity mismatch (owner review)

Website MST/name change does **not** change VietQR beneficiary.

Documented previously: receiving account name was the household business. Admin payment setup still defaults `holderType` to `household`.

**Do not treat bank details as updated.** Albert (2026-12-19): bank account change is already in process and will be applied when the new bank details arrive. Until then this repo leaves VietQR / bank credentials unchanged.

Owner must still verify:
- whose name is on the live VietQR / bank account
- whether the account should move to CÔNG TY TNHH SISTERS FLOWERS
- invoice provider legal name

Payment policy now says the VietQR account name is shown on the pay page, without claiming it is already the company account.

## External services (not verified by this change)

- [ ] Google Business Profile (Da Nang + Da Lat)
- [ ] Google Merchant Center business identity / address
- [ ] Google Search Console
- [ ] online.gov.vn e-commerce notice
- [ ] Bank / VietQR merchant records
- [ ] Invoice / e-invoice provider
- [ ] Business email signatures
- [ ] Other third-party profiles

## Tests

```
npm test          → 239/239 pass
npx tsc --noEmit  → clean
eslint (changed runtime files) → 0 errors (pre-existing img warning on MOIT badge)
```

Added `src/lib/legal-seller.test.ts`. Full `next build` was not run here (no isolated local DATABASE_URL in this environment).

Screenshots: capture on staging after Albert approves push (footer, terms, privacy, contact — all five locales). Live production still shows HKD until deploy.

## Deploy / rollback

1. Deploy app only.
2. Smoke footer + `/vi/terms` + `/en/privacy` + contact addresses.
3. Confirm Da Lat studio still shows 27T Thi Sách.
4. Confirm no shareholder data on public pages.
5. Rollback: previous app SHA.

## Remaining risks

- Live journal/workshop DB copy may still contain Hộc until content update.
- VietQR name may still be HKD.
- MOIT badge still unset.
- online.gov.vn registration not updated by this repo.
