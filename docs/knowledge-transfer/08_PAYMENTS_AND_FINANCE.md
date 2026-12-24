# 08 — Payments and Finance

Distinguish implemented, configured, enabled, and live-verified.

## Live observation — 2026-12-24

`GET /api/payments/methods`:

| City | vietqr selectable | Reason |
| --- | --- | --- |
| dalat | true | Da Lat household VietinBank account is active, verified, and seller-linked |
| danang | true | TNHH ACB account is active, verified, and seller-linked. Checkout must not fall back to the Da Lat account |

The Da Nang row was false earlier on 2026-12-24, before the TNHH ACB account was activated. A real transfer and staff confirmation were not executed in that activation step.

Earlier 2026-12-12 probe, before seller isolation, reported VietQR selectable for both cities. That older result is no longer the live rule.

## Live observation — 2026-12-12 (historical)

`GET /api/payments/methods?city=dalat` and `city=danang` then reported VietQR selectable for both cities. Other methods:

| Method | selectable | comingSoon |
| --- | --- | --- |
| payos | false | true |
| momo | false | true |
| zalopay | false | true |
| card | false | true |
| paypal | false | true |
| cash_pickup | false | false |
| cod | false | false |
| whatsapp | false | false |

VietQR selectable implies an active verified receiving account resolved for both cities at probe time. **LIVE_VERIFIED** for selectability only. A real bank transfer and staff confirmation were **not** executed. Settlement is therefore UNVERIFIED.

## Rails

| Rail | Implemented | Configured | Enabled live | Notes |
| --- | --- | --- | --- | --- |
| VietQR | Yes | Account verification inferred from selectable=true | Yes, selectable | QR via img.vietqr.io; staff confirms payment. No bank webhook. |
| payOS | Scaffold | UNKNOWN in production; unset in this VM | No | `createPayosPaymentLink` returns not activated; signature verify returns false |
| MoMo | Stub; customers may scan VietQR with MoMo app | No merchant adapter | No | coming soon |
| ZaloPay | Stub | No | No | coming soon |
| Cards | Stub | No | No | coming soon |
| PayPal | Stub | No | No | coming soon |
| Cash pickup | Studio recording yes | n/a | Online disabled | Checkout rejects |
| COD | Studio recording yes | n/a | Online disabled | Checkout rejects |
| Deposits | Studio yes; online shop charges full amount | n/a | Studio path | `depositAmount`, `OrderPayment.kind=deposit` |
| Refunds | `paymentStatus` can be `refunded` | Process UNKNOWN | UNVERIFIED | No dedicated refund provider flow found |
| WhatsApp | Chat only | n/a | Not a payment | |

## Payment intent flow

1. Checkout submit reprices server-side.
2. `createPaymentIntentForOrder` requires a selectable method.
3. VietQR intent is pending, expires in 24 hours, idempotency key `order:{id}:method:{method}:amt:{amount}:v1`.
4. Guest pays using QR on `/order/pay/[token]`.
5. Staff `confirmShopPaymentAction` marks intent paid, order paid, writes `OrderPayment`, advances status.
6. Guests do not self-report payment.

## Webhook security

Only payment webhook: `POST /api/payments/payos/webhook`. Unconfigured returns 503. Configured path currently fails signature check. Success stub does not mark intents paid. Fail-closed is safer than accepting unsigned events, but payOS cannot go live without implementing verification and activation.

## Reconciliation and reporting

- Admin report and CSV for managers.
- Paid revenue summary counts `paid` and `deposit`.
- Delivery margin uses customer fee versus `DeliveryBooking.actualCost` when recorded.
- Query window is newest orders, capped (implementation notes up to 2000).
- Product cost and gross margin: MISSING.
- Bank statement import: MISSING.
- E-invoice: MISSING. Receipt helper sets `isLegalEInvoice: false`.

## Financial architecture gaps

- No product cost ledger.
- No supplier purchasing module.
- No tax report.
- No automated reconciliation against bank credits.
- Activation checklist in `docs/SF_PAYMENTS_V1_ACTIVATION_CHECKLIST.md` still shows unchecked items; live selectability suggests VietQR account setup progressed after that document, but checklist was not updated. Treat checklist as stale.

## Business rules

Online checkout is prepaid. Payment policy says website receipts are not VAT e-invoices. Seller account name on VietQR is the household business receiving account.
