# 14 — Project History and Timeline

Reconstructed from git history, docs, and PRs. Dates are commit dates unless noted.

| When | Event | Why / notes | Still valid? |
| --- | --- | --- | --- |
| 2026-10-07 | Initial shop commit `3a8fe19` for Vercel testing | First digital storefront | Historical |
| 2026-10-07 | SQLite used for early deploys | Simple bootstrap | Superseded |
| 2026-10-17 | Catalog 2.0, Visual Identity 2.0, immersive hero, 3D PoC | Discovery and brand | Hero evolved; 3D remains experimental |
| 2026-10 onward | Multi-location and addons appear in SQLite migrations | Da Lat plus later Da Nang | Cities remain |
| 2026-11-10 | Postgres init migration | Move off SQLite | Current |
| 2026-11 | Customers auth, email logs, studio orders, journal, size prices, catalog AI, compare-at prices | Commerce expansion | Compare-at later removed |
| 2026-11-18 | Payments V1 design and implementation | VietQR first, staff confirm | Still the live rail |
| 2026-11 | Delivery settings become city-scoped | Different city fee ladders | Still valid; product prices later unified |
| 2026-11 | Supabase Mumbai then Singapore | Latency for Vietnam | Singapore is documented current |
| 2026-11 / later | Mail moved from Zoho to P.A Vietnam | Provider change | Current docs say Zoho retired |
| 2026-12-01 | Product and journal five locales | vi/en plus ru/ko/zh | Current rule |
| 2026-12-08 | Staff users, push, audit log | Replace single admin password model | Current |
| 2026-12-10 | Catalog visual duplicate cleanup | Keep base slugs, 308 redirects | Current |
| 2026-12-11 | ONE PRICE phases #318–#329 | Stop city price drift and client fee trust | Current invariant |
| 2026-12-11 | #317 closed | City sale scrub superseded | Do not merge |
| 2026-12-11 | Production 500 after column drop | Seed wrote dropped city prices; later client import broke build | Fixed by #331/#332 |
| 2026-12-11 | #333 mobile account + guest/member checkout | Registration discoverability | Current |
| 2026-12-11 | #334 shop intro wrap | Mobile horizontal scroll | Current |
| 2026-12-12 | This knowledge transfer audit | ChatGPT project handover | This pack |

## Rejected or superseded approaches

- Per-city sell prices and city overrides.
- Dual Regular/Sale compare-at columns.
- Bulk price panel.
- #317 city sale scrub as the final design.
- Client-trusted delivery fee.
- Online cash/COD.
- WhatsApp as a payment method.
- Franchise model (journal copy).
- SQLite as production database.
- Hostinger as current documented deploy target (README stale; scripts target VPS).

## Lessons learned

- Schema drops must land with seed/scripts updated, or production rebuilds fail and stale builds can query removed columns.
- Server-only modules imported by client components can fail `next build` even when TypeScript passes.
- Deploy should keep serving the previous build when a new build fails.
- Legal entity names in Merchant must match the registered seller.
