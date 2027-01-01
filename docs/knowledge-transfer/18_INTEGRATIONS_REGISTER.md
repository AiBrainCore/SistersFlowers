# 18 — Integrations Register

Count: **18**.

| ID | Integration | Purpose | Status | Config verified? |
| --- | --- | --- | --- | --- |
| I1 | Supabase Postgres | Primary database | DEPLOYED_UNVERIFIED connectivity from app; site pages that read catalog returned 200 | Credentials not inspected |
| I2 | Supabase Auth | Customer login | IMPLEMENTED | Google/Zalo enablement UNKNOWN |
| I3 | Supabase Storage | Catalog/journal/order/workshop files | IMPLEMENTED | Bucket policy UNKNOWN |
| I4 | VietQR image API | Payment QR images | LIVE_VERIFIED method selectable; QR render UNVERIFIED | Account verification inferred |
| I5 | payOS | Future automatic payments | PARTIALLY_IMPLEMENTED, not activated | Production keys UNKNOWN |
| I6 | P.A Vietnam SMTP | Transactional email | IMPLEMENTED_NOT_CONFIGURED status UNKNOWN in prod | Send not tested |
| I7 | OpenAI | Catalog enrichment and review search | IMPLEMENTED tooling | Key presence UNKNOWN |
| I8 | Google Merchant feeds | Shopping listings | LIVE_VERIFIED feed HTTP 200 | Merchant account acceptance UNKNOWN |
| I9 | Google local inventory | Local stock feed | HTTP 200 before reactivation; both stores enabled in code | |
| I10 | Google Business / Maps | Place links and reviews | PARTIALLY_IMPLEMENTED | Owner confirmed both profiles verified on 27 December 2026 |
| I11 | Google Tag Manager | Analytics | IMPLEMENTED component | Container ID UNKNOWN |
| I12 | Web Push / VAPID | Staff alerts | IMPLEMENTED | Prior deploy log said keys present |
| I13 | Zalo OAuth | Customer login | IMPLEMENTED_NOT_CONFIGURED or UNKNOWN | UI may show Zalo soon |
| I14 | Google OAuth | Customer login | IMPLEMENTED; enablement UNKNOWN | |
| I15 | Zalo / WhatsApp / Facebook / TikTok / Instagram links | Contact channels | Links only | |
| I16 | GitHub | Source and deploy trigger | LIVE_VERIFIED main is pulled by VPS | |
| I17 | Let's Encrypt or host TLS | HTTPS | LIVE_VERIFIED HTTPS; issuer UNKNOWN | |
| I18 | Brother DCP-T430W | Retired long-card printing | Offline historical tool | No active admin integration |

Not integrations: Grab is manual. MoMo app may pay a VietQR, but there is no MoMo merchant API.
