# Google Customer Reviews

Merchant Center account `5905263409`. This is separate from Product reviews and from Google Business Profile ratings.

## Opt-in

The survey opt-in is rendered on the order confirmation page `/{locale}/checkout/success` and again on the order tracking page when the customer opens the tracking link. The payment page does not show it.

Required fields sent to Google:

- `merchant_id`: `5905263409`
- `order_id`: the order reference
- `email`: the checkout email
- `delivery_country`: `VN`
- `estimated_delivery_date`: the order delivery date as `YYYY-MM-DD`

`products` with GTINs is omitted. The catalog has no GTINs, and none are invented.

The opt-in is skipped when the order is not a shop order, is cancelled, has no valid email or delivery date, uses the checkout test product, or the tracking token does not match.

Vietnamese and Korean are not in Google's opt-in language list, so those pages leave the language unset and Google uses the browser language. English, Russian, and Chinese set `en`, `ru`, and `zh-CN`.

## Store widget

The optional store widget is loaded on storefront pages with `merchant_id` `5905263409`, `position` `RIGHT_BOTTOM`, and `region` `VN`. Until Google has a store rating, the widget says that a rating is not available.

## What Merchant Center still needs

Google shows that Customer Reviews has not collected data until a customer sees the opt-in on a live confirmation page and the order is recorded. A code deploy alone does not fill that screen. Surveys are emailed a few days after the estimated delivery date.

Checkout, payment return, and the confirmation page stay on `https://sistersflowers.vn`. Pages start with `<!DOCTYPE html>`.
