# Product contact channels

Product pages show a labeled Order via Zalo link and a WhatsApp icon beneath Add to tray. The
active city selects the studio. Messages include the product name, SKU, selected
size, price, city, and product URL with `store_code`. WhatsApp uses a prefilled
text link. Order via Zalo opens the configured chat in one click and attempts to
copy the product message, including the actual selected size link. Customers
paste and send it manually; clipboard failure leaves a selectable message and a
copy button on the product page. No message or order is automatically submitted.

Owners edit city contacts in Admin → Reports → Contact settings. Defaults come
from studio-contacts.ts. Reports shows approximate clicks for the last 30 days
by product, city and channel, limited to 100 rows. Clicks do not confirm messages
or sales. No message text or visitor identifier is stored by this feature.

Product pages already provide Open Graph metadata; platforms control previews.
Apply the reviewed migration before deploying. Verify studio accounts and mobile
chat behaviour before release.

## Reporting after deployment

- The existing first-party product contact report remains unchanged in storage;
  the storefront omits clicks from staff/internal-browser sessions.
- The storefront also emits a GTM data layer custom event
  `product_contact_click` when a customer opens Zalo or WhatsApp. The only event
  fields are `contact_channel`, `product_slug`, `city`, and `locale`. There is
  no order ID, message text, phone number, destination URL or purchase value.
- In the existing GTM container, create a Custom Event trigger named
  `product_contact_click` and a GA4 Event tag with that exact event name, using
  the existing Google tag and Data Layer Variables for those four parameters.
  Preview before publishing, confirm one event per outbound click and no event
  on an internal browser; do not create a primary purchase conversion or send
  revenue. Existing enhanced-measurement `click` events are separate.
- Register event-scoped custom dimensions for channel/product/city/locale if
  needed for reports. Use GA4 session source/medium/campaign with the contact
  event. A contact click is not a received message; use the existing manual
  order acquisition source (Google, TikTok, Zalo, etc.) and confirmed paid orders
  in the admin to reconcile actual sales.
- Verify the product landing URL without `size` shows the catalog's minimum
  offered variant and that Merchant explicit `size=sm|md|lg` retains the requested
  variant and matching price. Check a fixed-price item too; neither network
  price data nor checkout charge logic is modified.
