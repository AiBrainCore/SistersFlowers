# Staff/internal traffic in GA4

The existing Google Tag Manager container and ecommerce event names are unchanged. The app excludes internal traffic before the container loads, rather than depending on a fixed office IP address:

- `/admin` and `/admin/*`, including the login screen: no GTM bootstrap or noscript iframe.
- Any storefront request with a staff session: no GTM container. The existing `sf_staff=1` browser marker also prevents ecommerce events.
- Staff can additionally select **Remember this work browser** on the admin login form. This creates a non-identifying, first-party `sf_internal_analytics=1` preference for up to one year. It persists after sign-out and is checked before GTM starts and before ecommerce events, so it follows the browser across networks, not IP addresses. Existing signed-in staff can sign out and sign back in with the option selected. Repeat on each work browser/device. Do not select it on customer-shared devices; sign back in with the option unchecked to clear the preference. Clearing site cookies also clears it.
- Public guests and ordinary customer accounts without these markers retain the existing deferred GTM bootstrap and ecommerce tracking. Admin operational records, order payment state and staff audit logs are not changed.

The admin's View Shop link deliberately opens the storefront with a fresh document (Next.js root layouts can persist over client-side navigation). Staff sessions and the opted-in browser remain excluded across both cities and all five locales. This preference is not an authentication or authorization mechanism. It does not hide orders from the admin system, and it does not retroactively alter historical Analytics reports.

## Verification after a separately approved deployment

1. With a fresh browser/profile, open the shop, add an item to a cart and open checkout. In Tag Assistant verify the Google tag and `view_item`, `add_to_cart`, `begin_checkout` still fire. Verify unpaid checkout does not send `purchase`; use an approved paid test only if needed.
2. Open `/admin/login`, then sign in with an existing staff account. Confirm `gtm.js` and the GTM noscript iframe are absent; the admin still works.
3. Open View Shop, navigate across product and checkout pages; confirm no GTM request and no ecommerce pushes. Repeat for staff accounts scoped to both Đà Nẵng and Đà Lạt if available.
4. Sign out and sign back in using the remember-browser checkbox, then sign out again and manually open the shop. Confirm the same absence of tracking. Sign in with the box unchecked, sign out, reopen the shop, and verify normal tracking returns. Use a separate clean profile for step 1 to avoid marking a real customer as staff.
5. The Google Ads account, GA4 property, GTM container configuration, consent configuration, and actual paid-purchase rules are not modified by this change. No test clicks on live ads are required.
