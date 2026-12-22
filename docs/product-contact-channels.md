# Product contact channels

Product pages show compact Zalo and WhatsApp icons beneath Add to tray. The
active city selects the studio. Messages include the product name, SKU, selected
size, price, city, and product URL with `store_code`. WhatsApp uses a prefilled
text link. Zalo opens the configured chat after the customer copies the message.
Customers send it manually. Clipboard failure leaves the message selectable.

Owners edit city contacts in Admin → Reports → Contact settings. Defaults come
from studio-contacts.ts. Reports shows approximate clicks for the last 30 days
by product, city and channel, limited to 100 rows. Clicks do not confirm messages
or sales. No message text or visitor identifier is stored by this feature.

Product pages already provide Open Graph metadata; platforms control previews.
Apply the reviewed migration before deploying. Verify studio accounts and mobile
chat behaviour before release.
