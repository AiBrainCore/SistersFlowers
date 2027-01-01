# Sisters Flowers consent rollout

Approved design: a nonblocking bottom notice and optional preferences panel (five languages). No dependencies, database migration, checkout/payment changes or GSC/Ads account changes.

- A first-party, versioned cookie records analytics and advertising choices and timestamp for 180 days; missing, stale or malformed choice is denied. The choice can be changed in the footer and policy page.
- On each page, consent defaults are queued before the GTM network request. The current public GTM container has the GA4 destination G-2YTLLV1HET, and GA4 event tags; no standalone Meta Pixel tag was found in the public container. GTM only downloads once analytics is accepted. Advertising-only consent does not start that GA4-only container.
- For analytics consent without advertising consent, Google ad_storage, ad_user_data and ad_personalization are denied; ads_data_redaction is enabled and URL passthrough disabled. Optional events/campaign storage/purchase marker and the store rating widget are gated. The separate, previously implemented Google Customer Reviews post-purchase survey is not a marketing/analytics tag and retains its own Google opt-in flow. Review its specific pre-survey data disclosure/consent separately with the merchant before claiming full legal compliance; never send order/contact information into GA4 events.
- Both buttons equally prominent. Withdrawing an already allowed category sends denial, clears accessible analytics/ad cookies and relevant local storage, then reloads to stop previously initialized scripts. The cart and essential storage are never cleared.
- Staff/admin exclusion is retained. No noscript iframe that bypasses consent.
- If new Meta or other third-party tags are later added to GTM, they must require the relevant consent via an Additional Consent Check and be tested before publishing; Google defaults alone do not govern custom tags.

## Deployment acceptance (no account settings changed by this PR)

Use an isolated browser session and Google Tag Assistant to verify:
1. Fresh page before choice / Reject optional: no GTM/GA4/Ads/Meta network requests or their cookies, aside from the separately disclosed Google Customer Reviews offer on an eligible real checkout confirmation. No ecommerce/purchase data or optional campaign storage.
2. Analytics only: GTM/GA4 loads once; consent defaults before load, analytics granted, ad_storage/ad_user_data/ad_personalization denied; check actual network that no advertising user data is sent. Published GTM has automatic Google user-provided data detection enabled, so review its settings and disable unnecessary auto-collection before claiming advertising-data protection verified. If unable to verify, do not publish new ad tags or enable enhanced conversions. No existing Ads account or GTM published settings changed here.
3. Advertising only: the existing GA4 container does not load. Both allowed: the current container loads once and consent flags reflect both choices. Verify page view and eligible paid purchase with an authorized test or browser mock, never a fabricated real conversion.
4. Withdrawal: denial followed by reload (inform user if unsaved form), no optional network after reload, cart/language/city/payment still work. Reopen settings via footer, five locales and mobile. Verify no public analytics on staff/internal paths.

The browser receipt contains policy version, purposes and timestamp; this small implementation does not create a server-side consent log or by itself establish all obligations for personal data protection or international transfers. Confirm whether additional durable proof/retention is required under local law and GDPR before declaring compliance. The site policy describes the current cookie categories and Google services; maintain it when tags change.
