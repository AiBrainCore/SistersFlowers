# 20 — Documentation Conflicts

| Topic | Older / conflicting source | Current evidence | Treat as |
| --- | --- | --- | --- |
| Hosting | Former README incorrectly said Hostinger | SUPER DATA VPS `/var/www/sisters-flowers` | Resolved in current README |
| Geography | README says Da Lat storefront | Two studios in contacts and legal disclosure | README stale |
| Languages | README and UI rule mention EN/VI | Five locales in config and dictionaries | Older docs stale |
| Default locale | Early setup note said `/` redirects to `/en` | `defaultLocale` is `vi` | Older note stale |
| Database | PR #5 documents SQLite bootstrap | Prisma provider is PostgreSQL | PR #5 obsolete |
| Mail | Payments V1 docs say Zoho works | `docs/auth-and-email.md` says Zoho retired | Payments docs stale on mail |
| Staff auth | Payments audit says single admin password | StaffUser roles exist | Audit snapshot stale |
| Checkout handoff | Payments audit mentions WhatsApp handoff | Storefront checkout is prepaid VietQR | Audit snapshot stale |
| City prices | Catalog AI doc, merchant doc, journal seed, and shop copy mention city prices | ONE PRICE code and schema | Copy/docs stale |
| Grand size | Catalog AI doc says keep Grand prices | `priceGrand` dropped | Doc stale |
| Staff mail language | i18n rule says staff emails always Vietnamese; auth doc says studio alerts English | `mailStaffLocaleForCustomer` uses vi or en by customer locale | Rules disagree; code is the runtime fact |
| Brand year | Mail layout `MAIL_BRAND_SINCE = 2000` | Footer and JSON-LD use 2020 | Conflict; legal founding year UNVERIFIED |
| Cash defaults script | `apply-storefront-payments.mjs` enables COD/cash | Runtime forces those methods off for online checkout | Script stale relative to runtime |
| Payments checklist | VietQR items unchecked | Live methods endpoint shows VietQR selectable | Checklist not updated |
| UI orange token | Rule cites `#C24712` | CSS `--citrus` is `#b0542c` | Token drift |
| Facebook URL | `.env.example` optional `sistersflowers92` | Studio contacts use city pages | Example may be stale |
| Da Nang opening | Journal seed says preparing to open | Contacts treat Da Nang as an operating studio | Seed copy may be historical narrative |
| Hosting comments | Former hosting-specific comments in `next.config.ts` | Current deploy is SUPER DATA VPS | Resolved; no runtime change |

Preserve these documents as history. Do not “fix” them during knowledge transfer unless a later approved docs task says so. This audit did not rewrite existing docs.
