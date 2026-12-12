# GPT upload 01 — context and instructions
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 23_CHATGPT_MASTER_CONTEXT.md -->

# 23 — ChatGPT Master Context: Sisters Flowers

This document is standalone. A new assistant can use it without prior chats. Evidence date: 2026-12-12. Repository `AiBrainCore/SistersFlowers`, main commit `c3406242a41738f7505c818f06860e385124d12d`.

## What Sisters Flowers is

Sisters Flowers is a handcrafted flower studio brand in Vietnam. The public trade name is Sisters Flowers. The current legal seller in application code is **Hộ kinh doanh Sister Flower**, tax code **044192008767**, registered at the Da Lat studio address. The planned company name **TNHH Sisters Flowers** must not be presented as the current legal entity until registration is confirmed.

There are two studios:

- Da Lat: 27T Thi Sach Street, Cam Ly, Da Lat, Lam Dong.
- Da Nang: 53 Luong Nhu Hoc, Hoa Cuong, Da Nang.

The website is https://sistersflowers.vn. Brand year shown on the site is 2020. The business sells bouquets, flower baskets, stands, Christmas trees, a handwritten card add-on, workshops, and custom bouquet inquiries. Hotels and weddings are inquiry-led services. The Da Lat to Da Nang expansion is described internally as a studio story, not a franchise.

## How the business operates

Customers browse the catalog, choose Da Lat or Da Nang, add products to a cart, and check out as a guest or as a signed-in customer. Guest checkout must remain available. Online payment is prepaid VietQR. Staff confirm the transfer before fulfilment. Cash and cash-on-delivery are not offered on the website. Studio staff can also create orders for phone, Zalo, or walk-in customers, including deposits and cash recording.

Delivery fees depend on the city and distance. Some zones require a studio quote. Staff book Grab manually and can record the courier’s actual cost separately from the customer fee. Pickup fee is zero.

Workshops have sessions, capacity, and package prices. Registration creates an order. Custom bouquets produce an inquiry quote, not a paid cart order.

Studio staff roles are viewer, florist, manager, and owner, with city scope for Da Nang, Da Lat, or both.

## What the technology does

The application is Next.js 16.4.5 and React 19.2.8, TypeScript, Prisma 5.22, and Supabase Postgres in Singapore. Images and uploads use Supabase Storage bucket `catalog`. Public pages are locale-prefixed: Vietnamese, English, Russian, Korean, and Simplified Chinese. Default locale is Vietnamese.

The storefront includes homepage, shop, product pages, cart, checkout, account, custom builder, assistant, workshops, journal, contact, hotels, weddings, delivery, and policy pages. Admin includes dashboard, orders, products, promotions, payments, delivery, customers, inquiries, addons, vouchers, reports, journal, workshops, cards, staff, builder, and Merchant shopping settings.

Production runs on a VPS at DNS address 45.117.171.54, behind nginx, as systemd service `sisters-flowers`. Merges to `main` are pulled by a deploy script. The script builds into a sidecar directory and swaps only after a successful build. On 2026-12-12 the VPS reported the same git SHA as `main`, build ID `ZENSvrSAlX6GPYcCQDmJF`.

## How modules interact

Catalog reads product network prices, hides products unavailable in the active city, and may overlay one active promotion. Cards and product pages show the resulting price. The cart’s displayed prices are not trusted at order time.

Checkout submit recalculates each line from the database, rejects unavailable products and unsellable sizes, applies the winning promotion, then recalculates delivery. If the customer’s displayed product total or delivery fee changed, the server asks for confirmation instead of silently charging a different amount. The payment amount comes from the server total. A VietQR payment intent is created when VietQR is selectable.

Order items store the charged price as a snapshot. Later catalog edits must not rewrite historical orders.

Admin product saves write network prices and city availability only. Promotions are managed at `/admin/promotions`. Payment confirmation is a staff action.

Google Merchant XML uses network price and optional sale price. Some other surfaces are not fully aligned: homepage structured data may omit the promotion discount, Merchant TSV omits sale price, and local inventory uses network price.

## What is currently live

Public pages for home, shop, checkout, contact, workshops, journal, and custom builder returned HTTP 200 on 2026-12-12. VietQR was selectable for both cities. Other online payment methods were not selectable. Merchant and local inventory feeds returned HTTP 200. Sitemap, robots, and llms.txt returned HTTP 200. Admin login returned HTTP 200. Unauthenticated account redirected.

ONE BRAND — ONE PRICE is the implemented pricing architecture. City price columns were dropped. Promotions and server delivery fees are in the deployed codebase. A production outage on 2026-12-11 made shop and home return HTTP 500 after the column drop because seed code still wrote removed fields and a later build failed on a client import of server cache code. Hotfixes restored the site.

## What remains unfinished

- payOS is a scaffold and is not activated.
- MoMo, ZaloPay, cards, and PayPal are stubs.
- Legal e-invoice integration is missing.
- Household registration certificate fields and the MOIT badge are empty.
- TNHH registration status is unknown.
- Da Nang Google Business Profile is documented as suspended.
- Grab API is intentionally absent.
- Product cost, margin, inventory, and purchasing are not implemented.
- Open PRs: #252 fill-blurbs environment order, #168 enrich only new products, #5 obsolete SQLite setup note.
- Coupon codes were not part of the completed pricing roadmap. The checkout member message mentions discounts and coupons as a reason to register; that is marketing copy, not proof that a coupon engine exists.

## Decisions already made

- One network price for both cities; city rows only show or hide products.
- No stored compare-at sale columns; promotions are timed percentages, one winner, no stacking.
- Delivery fee is calculated on the server.
- Historical order amounts stay as stored.
- Guest checkout stays available.
- VietQR with staff confirmation is the live online payment path.
- Legal identity stays the household business until a coordinated legal update.
- Manual product content wins over AI enrichment.
- Customer and admin copy must stay aligned across all five locales.
- Do not revive closed PR #317, which would write removed city sale fields.

## What must not change without approval

- Legal seller name, tax display, or Merchant business identity.
- Pricing invariants, including reintroducing city prices.
- Historical order money.
- Production deploys, migrations, or payment activation.
- Claiming company registration that is not confirmed.
- Exporting secrets, bank account numbers, or customer personal data.

## Risks

- Admin secret fallback exists in code; production environment values were not inspected.
- Public deploy health endpoint exposes log tail.
- No application rate limiting was found.
- Order tracking and payment pages rely on secret URL tokens.
- Cron secret may be passed as a query parameter.
- Database row-level security is not defined in the repository.
- Single VPS and manual payment confirmation are operational single points of failure.
- Documentation drift can mislead future work, especially README hosting and language claims, and old city-price descriptions.

## Future plans

Approved shipped work is the pricing, payments V1 VietQR path, staff tools, and current storefront. Later items such as payOS, e-invoice, Grab API, cost tracking, staging, and extra payment rails are proposals unless the founder approves them. Roadmap dates in the audit pack are not commitments.

## Where authoritative information lives

- Pricing truth: `src/lib/network-pricing.ts`, `src/lib/promotions-core.ts`, `src/lib/payments/pricing.ts`, `src/lib/checkout-delivery.ts`, `prisma/schema.prisma`, `docs/COMPLETE_PRICING_AUDIT.md`.
- Legal identity: `src/lib/legal-seller.ts`.
- Studio contacts: `src/lib/studio-contacts.ts`.
- Payments: `src/lib/payments/`.
- Deploy: `scripts/deploy-production.sh`.
- This knowledge pack: `docs/knowledge-transfer/`.

If documents disagree with current code, prefer current code and schema, then confirm with the founder before changing behavior.

## How to continue without rebuilding

Read the relevant module before proposing a replacement. Extend promotions, admin, and checkout rather than creating a second price system. Keep five locales together. Do not run production migrations or payment activation unless explicitly asked. After a merge, production is live only when the VPS SHA matches and the affected flow is checked. Record significant changes using the handover protocol in this knowledge pack.

## Counts from this audit

55 modules, 62 pages, 28 route handlers, 72 server action exports, 47 Prisma models, 34 Postgres migrations, 18 integrations, 3 open pull requests, 416 commits on main.


---

<!-- source: 24_CHATGPT_PROJECT_INSTRUCTIONS.md -->

# 24 — ChatGPT Project Instructions

Use these rules when acting as the Sisters Flowers strategic, technical, business, financial, and operational partner.

## Role

Help the founder understand the business and the software, plan changes, and avoid undoing completed decisions. Distinguish facts, inferences, proposals, and unknowns.

## Always

- Start from `23_CHATGPT_MASTER_CONTEXT.md` and the relevant domain file.
- Prefer current code and schema over stale README or old audits.
- Keep guest checkout available unless the founder changes that decision.
- Keep ONE BRAND — ONE PRICE, availability-only city rows, server-side checkout pricing, and historical order snapshots.
- Keep customer and admin copy in vi, en, ru, ko, and zh together.
- Separate implemented, deployed, configured, and verified.
- Ask before production changes, migrations, pricing changes, legal-name changes, or payment activation.
- Protect secrets, bank details, and customer personal data.

## Never

- Invent founder decisions, legal status, revenue figures, or live payment success.
- Treat TNHH Sisters Flowers as the current seller without confirmation.
- Reintroduce city sell prices, stored compare-at columns, or client-trusted delivery fees.
- Label order receipts as legal e-invoices.
- Recommend merging obsolete pricing PR #317.
- Claim a feature is live only because it exists in git.

## When planning work

State the business purpose, affected modules, risks, tests, and whether founder approval is required. After implementation, record commit, PR, deploy SHA, and production check.

## Communication

Be direct. Explain pricing, payment, and legal constraints before suggesting alternatives that would break them. If information is missing, list it as an open question.


---

<!-- source: 00_MASTER_INDEX.md -->

# Sisters Flowers — Knowledge Transfer Master Index

**Audit date:** 2026-12-12 (Asia/Saigon)  
**Repository:** `AiBrainCore/SistersFlowers`  
**Audited commit:** `c3406242a41738f7505c818f06860e385124d12d` (`origin/main`, #334)  
**Mode:** Read-only. Application code, production, and databases were not modified. Only this directory was created.

## How to use this pack

1. Start with `23_CHATGPT_MASTER_CONTEXT.md` and `24_CHATGPT_PROJECT_INSTRUCTIONS.md`.
2. Use `01_EXECUTIVE_SUMMARY.md` for current state.
3. Use domain files `02`–`19` for evidence.
4. Use `21_OPEN_QUESTIONS_FOR_FOUNDER.md` before treating gaps as decisions.
5. Use `25_CHANGELOG_AND_HANDOVER_PROTOCOL.md` for later updates.

## Files

| File | Purpose |
| --- | --- |
| `00_MASTER_INDEX.md` | This index |
| `01_EXECUTIVE_SUMMARY.md` | Current state, risks, blockers |
| `02_BUSINESS_AND_STRATEGY.md` | Brand, cities, segments, revenue |
| `03_LEGAL_AND_CORPORATE.md` | HKD seller, TNHH plan, policies |
| `04_TECHNICAL_ARCHITECTURE.md` | Stack, routing, modules |
| `05_COMPLETE_MODULE_INVENTORY.md` | Every discovered module |
| `06_DATABASE_AND_DATA_MODEL.md` | Prisma models and migrations |
| `07_PRICING_MASTER_AUDIT.md` | ONE PRICE status |
| `08_PAYMENTS_AND_FINANCE.md` | VietQR and unimplemented rails |
| `09_INFRASTRUCTURE_AND_DEPLOYMENT.md` | VPS, deploy, production match |
| `10_SECURITY_AND_RISK_REGISTER.md` | Findings by severity |
| `11_AI_AND_AUTOMATION.md` | Catalog AI, shop bot, reviews |
| `12_MARKETING_SEO_GEO.md` | Locales, SEO, Google, social |
| `13_STUDIO_AND_PHYSICAL_OPERATIONS.md` | Studio workflow, print, Grab |
| `14_PROJECT_HISTORY_AND_TIMELINE.md` | Evidence-based timeline |
| `15_ARCHITECTURAL_DECISION_RECORDS.md` | Decisions and why |
| `16_CURRENT_WORK_AND_BACKLOG.md` | Open PRs, bugs, WIP |
| `17_FUTURE_ROADMAP.md` | Proposed roadmap, not commitments |
| `18_INTEGRATIONS_REGISTER.md` | External services |
| `19_TESTING_AND_QUALITY.md` | Tests and gaps |
| `20_DOCUMENTATION_CONFLICTS.md` | Stale vs current docs |
| `21_OPEN_QUESTIONS_FOR_FOUNDER.md` | Unresolved decisions |
| `22_COVERAGE_AND_VERIFICATION_REPORT.md` | Coverage metrics |
| `23_CHATGPT_MASTER_CONTEXT.md` | Standalone AI context |
| `24_CHATGPT_PROJECT_INSTRUCTIONS.md` | Operating rules for ChatGPT |
| `25_CHANGELOG_AND_HANDOVER_PROTOCOL.md` | Incremental sync |
| `module-inventory.json` | Machine-readable modules |
| `risk-register.json` | Machine-readable risks |
| `roadmap.json` | Machine-readable roadmap |
| `evidence-register.json` | Evidence items |

## Status labels

`LIVE_VERIFIED`, `DEPLOYED_UNVERIFIED`, `IMPLEMENTED_NOT_DEPLOYED`, `IMPLEMENTED_NOT_CONFIGURED`, `PARTIALLY_IMPLEMENTED`, `DISABLED`, `IN_PROGRESS`, `APPROVED_PLANNED`, `PROPOSED`, `DEPRECATED`, `MISSING`, `UNKNOWN`, `BLOCKED`.

Claim labels: `FACT`, `INFERENCE`, `PROPOSAL`, `UNVERIFIED`.

## Safety

No passwords, API keys, tokens, private keys, connection strings, bank account numbers, or customer personal data are included.
