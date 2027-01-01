# 05 — Complete Module Inventory

> Historical inventory from December 2026, not the current runtime map. The
> rule-based Shop Bot described in §14 was never mounted in the current locale
> layout and is retired in the legacy Shop Bot cleanup. Ivory remains the live
> web/Messenger assistant. Checkout continues to read the former Shop Bot
> handoff storage key through `src/lib/checkout-hints.ts` so existing sessions
> retain their hotel details. Other entries (including B2B and card printing)
> also describe older states; verify current code before using this as a plan.
> The Classic homepage and Hero 3D experiment were also removed in January
> 2027. Their former public URLs (including `/hero-preview`) redirect directly
> to the locale homepage; Homepage V2 and admin Hero preview remain active.

Discovered modules: **55**. Each entry records purpose, implementation, status, and gaps. Production verification is page-level unless noted. “Deployed” means the code is on `main` and production SHA matched `main` on 2026-12-12; feature behavior beyond HTTP 200 is DEPLOYED_UNVERIFIED unless marked LIVE_VERIFIED.

Legend for the short status column: implementation / deployment / operations.

---

## 1. Storefront homepage
- Purpose: Brand entry, city choice, featured products, reviews.
- Implementation: `src/app/[locale]/page.tsx`, `homepage-hero-slide.tsx`, `homepage-hero-carousel.tsx`, `withActivePromotions`. See [Homepage Editorial Commerce](../homepage-editorial-commerce.md).
- Routes: `/{locale}`.
- Models: Product, Category, GooglePlaceSnapshot, Promotion.
- Status: implemented / deployed / LIVE_VERIFIED HTTP 200.
- Gaps: homepage JSON-LD may omit promotion discount.
- Tests: none page-level.
- Decisions: none open for core page.

## 2. Classic homepage
- Purpose: Preserved previous homepage for comparison.
- Files: `src/app/[locale]/classic/page.tsx`.
- Status: implemented, noindex, robots disallow. Not linked from nav.
- Security: public but unindexed.

## 3. Hero 3D proof of concept
- Purpose: Experimental 3D hero.
- Files: `hero-3d/page.tsx`, `immersive-hero-3d.tsx`, `bouquet-model-viewer.tsx`, `public/models/*`.
- Status: experimental, noindex. Not the live homepage.
- Dependency: `@google/model-viewer`.

## 4. Hero preview redirect
- Purpose: Old preview URL.
- File: `hero-preview/page.tsx` redirects to locale home.
- Status: DEPRECATED redirect.

## 5. Product catalog
- Purpose: Browse published products for the active city.
- Files: `shop/page.tsx`, `product-card.tsx`, `src/lib/products.ts`.
- Routes: `/{locale}/shop`, `/{locale}/shop/[slug]`.
- Models: Product, ProductCityAvailability, Category, ProductAttribute, Promotion.
- Status: implemented / deployed / LIVE_VERIFIED HTTP 200.
- Known: intro previously scrolled horizontally; fixed in #334.
- Tests: `network-pricing.test.ts`, `pricing-acceptance.test.ts`.

## 6. Categories and attributes
- Purpose: Occasions plus flower/color/style filters.
- Files: `categories.ts`, `catalog-attributes.ts`, `catalog-filters.tsx`.
- Models: Category, ProductCategory, CatalogAttribute, ProductAttribute.
- Status: implemented / deployed / unverified filter behavior.

## 7. Product sizes
- Purpose: S/M/L ladder for bouquets and Christmas trees.
- Files: `product-sizes.ts`, `network-pricing.ts`, `product-purchase.tsx`.
- Status: implemented. Missing size does not invent a price.
- Legacy: Grand price column removed; display label helper still accepts `grand`.

## 8. Product availability
- Purpose: Hide or show a product per city.
- Files: `product-city.ts` `upsertProductCityStock`.
- Model: ProductCityAvailability.available.
- Status: implemented. City prices removed.

## 9. Search and filters
- Purpose: Accent-insensitive search, price range, attributes, product type.
- Files: `catalog-query.ts`, `catalog-filters.tsx`, `header-search.tsx`.
- API: `GET /api/shop/count`.
- Status: implemented / deployed / unverified.

## 10. Cart
- Purpose: Client cart with sizes and addons.
- Files: `cart-context.tsx`, `cart-drawer.tsx`.
- Status: implemented. Client prices are hints; server reprices at checkout.
- Storage key historically `sf-cart-v3` per payments audit; current key should be confirmed in cart context if changed later.

## 11. Checkout
- Purpose: Collect fulfilment, contacts, payment method, place order.
- Files: `checkout/page.tsx`, `checkout-form.tsx`, `actions/orders.ts`.
- Routes: `/{locale}/checkout`, `/{locale}/checkout/success`.
- Models: Order, OrderItem, Customer, PaymentIntent, DeliveryZone.
- Status: implemented / deployed / LIVE_VERIFIED page 200. Order placement not executed in this audit.
- Security: server reprice and delivery fee check.
- Tests: `payments/pricing.test.ts`, `checkout-delivery.test.ts`.

## 12. Guest and member checkout choice
- Purpose: Let buyers continue as guest or sign in/register, with a short benefits line.
- Files: `checkout-buyer-mode.tsx`, `auth-next-path.ts`.
- Status: implemented in #333 / deployed with later main / unverified interaction.
- Guest checkout remains available. Default selection is guest.

## 13. Custom bouquet builder
- Purpose: Compose a bouquet and send an inquiry quote.
- Files: `custom/page.tsx`, `bouquet-builder.tsx`, `builder-settings.ts`, `data/bouquet-builder.ts`.
- Route: `/{locale}/custom`. LIVE_VERIFIED HTTP 200.
- Models: BuilderSettings, Inquiry.
- Gap: does not create a cart order or payment intent.
- Admin: `/admin/builder`.

## 14. Shop bot and assistant
- Purpose: Guided recommendation flow.
- Files: `src/features/shop-bot/*`, `src/components/shop-bot/*`, `actions/shop-bot.ts`, `assistant/page.tsx`.
- Status: implemented and mounted in locale layout. Not an external LLM call in the recommendation path reviewed; catalog adapter uses product price.
- Docs: `docs/shop-bot-social-greetings.md` (paste greetings; no social APIs).

## 15. Customer accounts
- Purpose: Register, login, profile, recent orders.
- Routes: `/{locale}/account`, `/account/login`, `/account/register`. Auth callbacks under `/auth/*`.
- Status: implemented. Unauthenticated `/en/account` returned 307 on 2026-12-12.
- Providers: email/password; Google and Zalo depend on configuration. Production enablement of Google/Zalo is UNKNOWN.
- Mobile header now exposes Account outside the hamburger (#333). LIVE_VERIFIED: homepage HTML includes account aria-label.

## 16. Guest checkout
- Purpose: Buy without an account.
- Implementation: `upsertBuyerCustomer` with optional known customer id; guest provider rows.
- Status: implemented. Documented as required to stay available.

## 17. Order payment page
- Purpose: Show VietQR for an order.
- Route: `/{locale}/order/pay/[token]`.
- Access: tracking token.
- Status: implemented. Live payment completion UNVERIFIED.

## 18. Order tracking
- Purpose: Guest status page.
- Route: `/{locale}/order/track/[token]`.
- Status: implemented. Token is the credential.

## 19. Studio orders
- Purpose: Staff-created orders for phone/Zalo/walk-in.
- Files: `studio-order-form.tsx`, admin actions `createStudioOrderAction`, photos in `studio-order-photos.ts`.
- Routes: `/admin/orders/new`; old `/admin/studio-orders` redirects.
- Pricing: manual line prices, deposits, cash/COD recording.
- Status: implemented / deployed / unverified in admin UI.

## 20. Admin dashboard
- Purpose: KPIs and operational overview.
- Route: `/admin`.
- Files: `admin-dashboard-stats.ts`, `dashboard-charts.tsx`.
- Status: implemented. Login page LIVE_VERIFIED HTTP 200. Authenticated dashboard UNVERIFIED.

## 21. Order management
- Purpose: Day board, status, edit, cancel, acknowledge, checklist.
- Routes: `/admin/orders`, `/admin/orders/[id]`, `/admin/orders/[id]/edit`.
- Models: Order, OrderStatusHistory, FulfillmentChecklist, OrderMedia.
- Status: implemented. Hard delete hidden in later UX work; `deleteOrderAction` still exists — confirm current UI exposure before use.

## 22. Payments administration
- Purpose: Methods, receiving accounts, staff confirm, test product.
- Route: `/admin/payments`.
- Models: PaymentMethodSetting, PaymentAccount, PaymentIntent.
- Status: implemented. VietQR selectable live.

## 23. Delivery
- Purpose: Public explanation plus admin zones and fees; checkout calculation.
- Routes: `/{locale}/delivery`, `/admin/delivery`.
- Models: DeliverySettings, DeliveryZone, DeliveryBooking.
- Status: implemented. Server fee authority deployed.

## 24. Fulfilment
- Purpose: Pickup vs delivery, checklist, courier booking fields.
- Models: Order.fulfillment, FulfillmentChecklist, DeliveryBooking.
- Grab is manual. API: MISSING by design.

## 25. Addons
- Purpose: Handwritten card and optional gifts/partners.
- Files: `addons.ts`, `addon-availability.ts`, `/admin/addons`.
- Status: handwritten card available; gift/partner slugs hidden unless env flag.
- Model: Addon.

## 26. Partner vouchers
- Purpose: Issue/check/redeem partner treat codes.
- Files: `vouchers.ts`, `actions/vouchers.ts`, `/admin/vouchers`, `/voucher`.
- Status: implemented. Public check page exists; robots disallow `/voucher`.
- Security: voucher codes are bearer secrets; no rate limit found.

## 27. Promotions
- Purpose: Timed percent discounts.
- Files: `promotions.ts`, `promotions-core.ts`, `/admin/promotions`.
- Models: Promotion, PromotionProduct.
- Status: implemented #327. Active campaign contents UNKNOWN without DB read.

## 28. Workshops and events
- Purpose: Publish workshops, register guests, collect VietQR.
- Routes: `/{locale}/workshops`, `/{locale}/workshops/[slug]`, admin workshop pages, `POST /api/workshops/register`, `GET /api/admin/workshops/qr`.
- Models: Workshop and related session/package/registration models.
- Status: implemented / list page LIVE_VERIFIED 200.
- Docs: `docs/workshops.md`.

## 29. Journal
- Purpose: Studio stories and SEO content.
- Routes: `/{locale}/journal`, `/{locale}/journal/[slug]`, admin journal CRUD, `POST /api/admin/journal-image`.
- Models: JournalPost, JournalPostRevision.
- Status: implemented / list LIVE_VERIFIED 200.
- Editor: TipTap, sanitized HTML.

## 30. Customer reviews and votes
- Purpose: Product likes/stars and Google review display.
- Files: `product-votes.ts`, `guest-reviews.ts`, `home-reviews.tsx`, `POST /api/products/vote`.
- Models: ProductVote, GooglePlaceSnapshot.
- Status: implemented. Fallback ratings exist in code; live counts may differ after sync.

## 31. Notifications and transactional email
- Purpose: Order, auth, and status mail.
- Files: `src/lib/mail/*`, `NotificationOutbox`, `EmailDeliveryLog`, `EmailSuppression`.
- Route: `/{locale}/unsubscribe`.
- Provider: P.A Vietnam / maychuemail per current docs. Zoho retired.
- Production SMTP success rate: UNKNOWN.
- Customer mail is localized; staff mail locale follows customer locale rules in current mail code.

## 32. Staff push notifications
- Purpose: Alert staff devices about orders/payments.
- Files: `staff-push.ts`, admin push APIs, `public/admin-sw.js`.
- Status: implemented. Delivery skipped if VAPID keys missing. Prior deploy logs said VAPID keys present. Live push UNVERIFIED.

## 33. Google Merchant Center
- Purpose: Product feed for Shopping.
- Routes: `/feeds/google-merchant.xml`, `.txt`.
- Admin: `/admin/shopping` (owner).
- Status: XML LIVE_VERIFIED HTTP 200.
- Docs: `docs/google-merchant-feed.md`.

## 34. Google local inventory
- Purpose: Local inventory feed.
- Routes: `/feeds/google-local-inventory.xml`, `.txt`.
- Status: XML LIVE_VERIFIED HTTP 200. Da Lat and Da Nang stores enabled in code after the owner confirmed both profiles were verified on 27 December 2026.

## 35. Google Business Profile support
- Purpose: Maps links, review sync, local presence.
- Files: `studio-contacts.ts`, `google-reviews-sync.ts`, cron route.
- Status: PARTIALLY_IMPLEMENTED. Owner confirmed both Da Nang and Da Lat GBP profiles are verified on 27 December 2026.

## 36. Retired card printing
- The Brother long-card PDF and calibration admin tool is retired; it is not the handwritten card add-on or partner vouchers.
- The legacy `CardPrintProfile` data is archived by the pending decommission migration; see the migration and deployment notes. Do not execute it until the final production approval.
- Historical printer layouts require private archiving before deleting the remaining public image assets.

## 37. Reports and analytics
- Purpose: Payment/revenue report and CSV.
- Routes: `/admin/reports`, `GET /api/admin/reports/payments.csv`.
- Status: implemented for managers. Not a full accounting system.
- GTM component exists: `google-tag-manager.tsx`. Whether a container ID is configured in production: UNKNOWN.

## 38. Staff management
- Purpose: Create staff, roles, city scope, active flag.
- Route: `/admin/staff` (owner).
- Model: StaffUser, StaffAuditLog.
- Status: implemented.

## 39. Branch and city management
- Purpose: Da Lat and Da Nang cities, branches, city switcher.
- Files: `locations.ts`, `city-switcher.tsx`, `actions/location.ts`.
- Models: City, Branch.
- Status: implemented. No third city is active in seed comments (“Ensured 2 network cities”).

## 40. SEO, GEO, structured data
- Purpose: Metadata, canonical, hreflang, sitemap, robots, JSON-LD, llms.txt.
- Files: `src/lib/seo.ts`, `sitemap.ts`, `robots.txt/route.ts`, `llms.txt/route.ts`.
- Status: implemented. Sitemap LIVE_VERIFIED 200.
- Gap: some Offer prices lag promotions (see pricing audit).

## 41. Social channels
- Purpose: Contact via Zalo, WhatsApp, Facebook, Messenger, TikTok, Instagram links.
- Status: links only. No social publishing APIs.
- Instagram URL is hardcoded in mail/workshop contacts, not on studio contact cards.

## 42. Localization
- Purpose: vi, en, ru, ko, zh storefront and admin dictionaries.
- Files: `src/i18n/messages/*`, `src/i18n/admin/*`, `src/i18n/config.ts`.
- Status: implemented. Completeness of every string pair was not exhaustively diffed in this audit.
- Rule: never add a customer/admin string in only one language.

## 43. Inquiries
- Purpose: Wedding, hotel, and custom requests.
- Files: `inquiry-form.tsx`, `submitInquiryAction`, `/admin/inquiries`.
- Model: Inquiry.
- Status: implemented.

## 44. Hotels page
- Route: `/{locale}/hotels`. Implemented content page plus inquiry path.

## 45. Weddings page
- Route: `/{locale}/weddings`. Implemented content page plus inquiry path.

## 46. Legal and policy pages
- Routes: terms, privacy, payment-policy, return-policy, about, contact, delivery.
- Contact LIVE_VERIFIED 200.

## 47. Seller disclosure
- Component: `seller-disclosure.tsx`, data from `legal-seller.ts`.

## 48. Catalog import
- Scripts: `scripts/import-catalog-folder.mjs` and related catalog scripts.
- Status: operational tooling, not a storefront module.
- Docs: `docs/catalog-import.md`.

## 49. Catalog AI enrichment
- Scripts and libs: `scripts/enrich-catalog-ai.mjs`, `src/lib/catalog-ai/*`.
- Models: ProductAnalysis, CatalogEnrichmentJob, CatalogAttribute.
- Status: implemented tooling. Open PR #168 would change default selection.
- Docs: `docs/catalog-ai.md` is partly stale (Grand/city prices, EN/VI only).

## 50. Catalog copy fill and translation
- Scripts: `fill-product-blurbs.mjs`, `translate-catalog-five-locales.mjs`.
- Open PR #252 fixes env load order for fill-blurbs.

## 51. Duplicate catalog hygiene
- Review doc: `docs/catalog-duplicate-price-review.md`.
- Update 2026-12-26: the 12 historical visual-duplicate redirects are retired; absent products now use the normal storefront 404.

## 52. Deploy webhook
- Route: `/api/deploy` GET health, POST force deploy.
- Status: LIVE_VERIFIED GET. POST not invoked in this audit.

## 53. Cron endpoints
- `/api/cron/google-reviews`, `/api/cron/notifications`.
- Status: implemented. Schedule on VPS UNKNOWN.

## 54. Checkout test product
- Hidden SKU `SF-TEST`, enabled from admin payments for payment smoke tests.
- Status: implemented, unpublished unless enabled.

## 55. WebMCP / assistant discovery
- Routes/components: `.well-known/mcp/server-card.json`, `webmcp-tools.tsx`.
- Status: present. External consumption UNVERIFIED.

## 56. B2B contacts & campaigns (V1 + V2)
- Purpose: Owner-only CRM-lite for hotels/restaurants/etc. outreach (flowers + future 3D), separate from shop Customers.
- Routes: `/admin/b2b-contacts`, import, campaigns, analytics; cron `/api/cron/b2b-queue`.
- Files: `src/lib/b2b/*`, `src/app/admin/b2b-contacts/**`.
- Models: `B2bContact`, `B2bConsentEvent`, `B2bContactInterest`, `B2bMessage`, `B2bCampaign`, `B2bCampaignRecipient`, `B2bSendControl`; uses `EmailSuppression`.
- Status: implemented on local branch `cursor/b2b-contacts-1ff1`; **not** pushed/deployed as of release-readiness review; SMTP off; emergency stop default ON.
- Docs: `docs/b2b.md`, `docs/b2b/*`.
- Gaps: real send / DKIM / VN ad-email / TNHH copy approval; V3 CRM deferred.

## Hidden, disabled, abandoned

| Surface | Status |
| --- | --- |
| Classic homepage | Hidden from index |
| Hero 3D | Experimental |
| Hero preview | Redirect |
| Gift addons | Disabled by default |
| Cash/COD online | Disabled |
| payOS and card rails | Coming soon / not activated |
| Bulk pricing | Retired stubs |
| City price overrides | Removed |
| WhatsApp as payment | Not a payment method |
| Da Nang local inventory store | Enabled in code (SF-DANANG) |

## Cross-cutting gaps

- No end-to-end browser tests in repo.
- Admin authenticated flows were not exercised.
- Module count 55 is the audit inventory, not a framework module system.
