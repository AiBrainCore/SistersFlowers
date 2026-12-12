# 04 — CRM and B2B Architecture

Prefer extending existing models. Do not duplicate Customer, Inquiry, Order, or Branch.

## Current base

- `Customer`: name, email, phone, address, locale, provider, linked orders.
- `Inquiry`: variant, contact, date, message, hotel, room, venue, guests, city, status.
- `Order`: buyer, recipient, hotel name, room, source, branch, items.
- `Branch` and `City`: Da Lat and Da Nang operations.
- Public pages already exist for hotels, weddings, workshops, and custom bouquet inquiries.
- Partner vouchers exist; gift add-ons are hidden on the storefront unless enabled.

## CRM proposal

Add optional retention fields only after consent rules are approved:

| Function | Extend |
| --- | --- |
| Customer timeline | Existing customer orders and inquiries |
| Important dates | New optional records linked to Customer |
| Gift preferences | New optional records linked to Customer |
| One-click reorder | Rebuild cart from a past order using current network prices |
| Segmentation | Derived from paid order history |
| VIP | Derived, not a separate customer database |
| Abandoned checkout | New draft record; do not require registration to buy |
| Review requests | Existing review links; send only with a lawful basis |
| Lifetime value | Calculated, stored only if useful |

Guest checkout remains available. Marketing reminders require consent, unsubscribe, and a retention rule. Vietnam personal-data requirements must be confirmed before automated messages.

## B2B proposal

A company buyer is not the same as a city price list. B2B packages would be separately quoted services.

Suggested pipeline, mapped to current objects:

1. Lead discovery → Inquiry or a future lead record linked to Inquiry.
2. First contact → Inquiry status.
3. Meeting → Inquiry notes.
4. Quotation → new quote linked to Inquiry and later Order.
5. Contract → new contract linked to Customer or a company profile.
6. Recurring fulfilment → scheduled Orders generated from the contract, using agreed commercial terms rather than changing catalog city prices.

Possible later fields: company name, billing identity, contact role, contract dates, delivery schedule, agreed package, payment terms.

Subscriptions for homes or businesses should wait until fulfilment capacity and payment collection are defined.

## B2B package prices

Any package amounts in the strategy note are placeholders. Final prices require cost data and founder approval. They must not reintroduce per-city catalog prices.
