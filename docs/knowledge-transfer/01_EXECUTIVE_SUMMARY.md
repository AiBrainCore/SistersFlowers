# 01 — Executive Summary

**Verified:** 2026-12-12 Asia/Saigon  
**main SHA:** `c3406242a41738f7505c818f06860e385124d12d`  
**Production deploy log:** VPS reports the same SHA as current `origin/main`. **FACT**

## What this is

Sisters Flowers is a Vietnamese flower studio business with public studios in **Da Lat** and **Da Nang**, selling handcrafted bouquets, baskets, stands, Christmas trees, add-ons, and workshops through `https://sistersflowers.vn`. The digital system is a Next.js storefront plus studio admin, backed by Prisma and Supabase Postgres in Singapore.

## Current live state

| Area | Status | Evidence |
| --- | --- | --- |
| Public site | LIVE_VERIFIED | `/vi`, `/en/shop`, checkout, contact, workshops, journal, custom returned HTTP 200 on 2026-12-12 |
| Production matches main | LIVE_VERIFIED | `/api/deploy` log: `Already up to date (c3406242a41738f7505c818f06860e385124d12d)` |
| ONE BRAND — ONE PRICE | DEPLOYED_UNVERIFIED for catalog math; schema drop is in repo and deploy runs migrate | Phases #318–#332; `docs/COMPLETE_PRICING_AUDIT.md` |
| Timed % promotions | DEPLOYED_UNVERIFIED | Admin `/admin/promotions`; checkout reprice |
| Server delivery fee | DEPLOYED_UNVERIFIED | `resolveCheckoutDelivery`; `delivery_fee_adjusted` |
| VietQR checkout | LIVE_VERIFIED as selectable | `/api/payments/methods?city=dalat` and `danang`: `vietqr.selectable=true` |
| Other online methods | DISABLED / coming soon | payOS, MoMo, ZaloPay, card, PayPal not selectable |
| Cash / COD online | DISABLED | Not selectable on storefront |
| Guest checkout | LIVE_VERIFIED page loads; order placement not exercised in this audit | Guest remains available |
| Five locales | DEPLOYED_UNVERIFIED completeness | vi/en/ru/ko/zh in `src/i18n/config.ts` |
| Staff RBAC + push | DEPLOYED_UNVERIFIED | Roles viewer/florist/manager/owner; VAPID presence on VPS logged as present during prior deploys |
| Google Merchant feed | LIVE_VERIFIED HTTP 200 | Feed title observed for city `danang` |
| Da Nang local inventory | ENABLED in code | Owner confirmed GBP restored on 27 December 2026 |
| E-invoice | MISSING | Receipts explicitly not legal e-invoices |
| TNHH registration | UNKNOWN / not claimed | Docs say do not rename entity until registered |

## 2026-12-11 outage (resolved)

Phase 4B dropped city price columns. Production build then failed because `scripts/seed-christmas-trees.mjs` still wrote those fields, leaving a stale `.next` that queried dropped columns. Shop and homepage returned HTTP 500. Hotfixes #331 and #332 restored builds. After deploy, shop/home returned 200. **FACT** from deploy log and later probes.

## Highest risks

1. **High** — Public `GET /api/deploy` returns deploy log tail, which can include operational details. No secrets were copied into this pack.
2. **High** — Admin session signing falls back to `ADMIN_SECRET || "dev-secret"` and legacy bootstrap password fallback exists in `src/lib/admin-auth.ts`. Production env values were not inspected. If fallbacks are used in production, this is critical; current production env is UNKNOWN.
3. **High** — No application rate limiting found on login, checkout, voucher check, or workshop registration.
4. **High** — Tracking/pay pages are bearer-token URLs. Token secrecy is the access control.
5. **Medium** — Cron routes accept secret as query string.
6. **Medium** — Supabase RLS is not documented or present in migrations; app uses database URL / service role.
7. **Medium** — Legal registration certificate fields are unset; MOIT badge unset.
8. **Resolved** — Da Nang Google Business Profile restored, confirmed by the owner on 27 December 2026.

## Blockers and open work

- Open PRs: **#252** fill-blurbs env order; **#168** enrich-only-new (conflicts likely); **#5** obsolete SQLite local setup note.
- VietQR live settlement verification (bank credit vs staff confirm) was not observed.
- payOS adapter returns `payos_not_activated`; webhook signature always fails closed.
- Founder decisions listed in `21_OPEN_QUESTIONS_FOR_FOUNDER.md`.

## Counts

| Item | Count |
| --- | --- |
| Discovered business/technical modules | 55 |
| `page.tsx` routes | 62 |
| `route.ts` handlers | 28 |
| Server action exports | 72 |
| Prisma models | 47 |
| Postgres migrations | 34 |
| Integrations registered | 18 |
| Open PRs | 3 |
| Commits on main | 416 |

## What must not change without founder approval

- Legal seller identity and tax display
- ONE PRICE invariants (no city sell prices, no coupon stacking unless a new roadmap is approved)
- Historical order money
- Production deploy, migrations, payment activation
- Claiming TNHH Sisters Flowers before official registration
