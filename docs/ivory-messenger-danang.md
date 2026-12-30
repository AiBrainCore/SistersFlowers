# Ivory Messenger — Đà Nẵng only

## Existing configuration

The Meta app is Sisters Flowers Ivory (App ID 1214037071198234). The approved Messenger page is Hoa tươi Đà Nẵng - Sisters Flowers (page ID 134018413136950). Do not connect the Đà Lạt page or Instagram to this token. Meta app review is still required before customers outside app roles can use the integration.

The callback is https://sistersflowers.vn/api/ivory/channels/meta. On 2026-12-30 the server returned its verified challenge and rejected an invalid token (403); Meta independently returned HTTP 200 for the callback; token debugging confirmed a valid PAGE token for this app with pages_messaging and a Đà Nẵng target. This does not establish live messaging approval.

On the SUPER DATA VPS, store these keys in the protected server environment, not the repo:

- `IVORY_META_VERIFY_TOKEN`
- `IVORY_META_APP_SECRET`
- `IVORY_META_PAGE_TOKEN`
- `IVORY_META_MESSENGER_ENABLED=false` (default off; set true only for an explicitly authorized, controlled test after review of this PR).

Callback GET remains enabled while customer-message ingestion and outbound delivery are disabled. Deploying this PR alone does not activate messaging.

## Controlled test before publication

1. Confirm the app is in development mode and only Đà Nẵng is selected for Messenger. Do not subscribe Đà Lạt or Instagram.
2. Confirm the URL challenge and signature checks. Enable the flag only after approval, subscribe only the Đà Nẵng page to the messages and messaging_postbacks fields, and test with an assigned app-role account.
3. Messenger validates signatures and the approved page, acknowledges the webhook immediately, then processes replies using Next.js after(). The lightweight catalogue fetches only the required search/card columns with fresh city pricing and availability. This background work runs in the VPS process, not a durable external queue; do not restart the service during a test message. Send a Vietnamese and English greeting, verify all five vertical welcome choices (3+2 native buttons), try occasion, flower-type and budget choices, send a lower budget after a catalogue suggestion, and request a human. Verify DN links/prices and staff handoff. Repeat a signed message or postback event in the test environment: its unique event ID must cause at most one bot reply. Postbacks accept only predefined localized guide choices. Ensure an invalid signature, wrong page, echo, and missing event ID are ignored.
4. Staff should claim conversations in the SF Ivory admin, which pauses automatic replies. Native Business Suite staff messages are not a substitute for this handoff state. Delivery failures are recorded without raw credentials; ambiguous failures are not retried automatically.
5. Keep the flag disabled outside the controlled test until Meta completes app review and the owner approves public use. Do not publish or submit unverified privacy/data deletion details.

Rollback: disable the flag and restart the service only after authorization; remove the Đà Nẵng subscription if required. Never expose or copy secret values into logs or GitHub.
