# Seller separation phase 2

This note records the phase 2 security work. It is not a published policy change.

## Website operator and order seller

- Website operator: CÔNG TY TNHH SISTERS FLOWERS, MST 0402369164.
- Da Nang order seller: the same TNHH.
- Da Lat order seller: Hộ kinh doanh Sister Flower, MST 044192008767.

Footer and public site identity can keep the operator. Checkout, payment, receipt, and new order mail must use the order seller snapshot.

Historical receipts without `sellerSnapshot` must not fall back to TNHH.

## Draft legal wording — do not publish without Albert's approval

Suggested terms sentence:

"The website sistersflowers.vn is operated by CÔNG TY TNHH SISTERS FLOWERS. The seller of an order is the legal seller shown on checkout for the selected studio: CÔNG TY TNHH SISTERS FLOWERS for Da Nang, or Hộ kinh doanh Sister Flower for Da Lat."

Privacy, payment, and refund pages still need a reviewed draft that names both sellers and the operator separately.

## ACB readiness

Audit on 2026-12-24, after seller PRs #431, #432, and #433 were on production `main`:

- Seller migrations `20261223080000_seller_separation`, `20261223090000_dalat_hkd_seller`, and `20261223100000_seller_invoice_config` are applied.
- Both sellers are active and verified. `danang-studio` is linked to `tnhh-da-nang`. `dalat-studio` is linked to `hkd-da-lat`.
- Production has one receiving account: the Da Lat household VietinBank account, seller-linked, active, and verified. No TNHH / ACB account exists yet.
- Live `GET /api/payments/methods?city=danang` keeps VietQR not selectable. Da Lat VietQR stays selectable.
- 58 historical orders still have no seller snapshot. Later orders keep the seller frozen at creation. No backfill.

## Live ACB activation — 2026-12-24

After the owner asked for both cities to accept VietQR, production received the TNHH ACB account:

- Seller `tnhh-da-nang`, city `danang`, branch `danang-studio`
- Bank ACB, BIN `970416`, holder `CONG TY TNHH SISTERS FLOWERS`
- Active and verified
- Da Lat VietinBank account unchanged

Live checkout then showed VietQR selectable for both cities. Da Nang checkout names CÔNG TY TNHH SISTERS FLOWERS, MST 0402369164. Da Lat checkout names Hộ kinh doanh Sister Flower, MST 044192008767. A real bank transfer was not executed in this step.

NAPAS / VietQR lists ACB as BIN `970416`. SWIFT `ASCBVNVX` is the bank identifier; VietQR uses the BIN, not the SWIFT code. The ACB account number stays in the payment account record, not in this repository.

Dynamic order QR uses the frozen payment snapshot: seller account, order amount, and short transfer content. The static QR from the bank app is not the order QR.

## Historical order audit — 2026-12-23

Read-only. No order was backfilled.

| Group | Count | Evidence |
|---|---:|---|
| All orders before seller snapshots | 58 | `sellerId` and `sellerSnapshot` empty |
| Da Lat shop VietQR with receiving-account snapshot | 2 | Payee on the frozen payment snapshot is the Da Lat household account |
| Da Nang studio orders | 3 | COD or deposit, no bank intent |
| Da Lat studio orders | 53 | Studio cash, COD, or marked paid, no bank payee |

A sale-code prefix is not enough to assign a legal seller. The two VietQR payee snapshots are payment evidence, not a final accounting decision. Leave all 58 unmarked until the accountant confirms the date each seller started trading.

Historical receipts without `sellerSnapshot` show “seller not confirmed” and `MST: —`. They do not print TNHH as the order seller. The site footer may still name TNHH as the website operator.

## Post-merge security notes

- Manual payment confirmation now requires the payment intent to belong to the same order, and refuses a seller mismatch when both the order and the account snapshot name a seller.
- A city-scoped manager can only see and edit receiving accounts for that city.
- payOS webhook is inactive: missing credentials return 503, and signature verification currently always fails closed.
- Refunds are not an online payment flow. The published policy is no refunds for confirmed fresh flowers.
- `SellerInvoiceConfig` has RLS enabled, no public policies, and anon/authenticated roles cannot SELECT it. The table stores no provider secrets.

## Rollback

Do not roll production back to the pre-#431 payment fallback. That code can send Da Nang payments to the Da Lat household account. If a rollback is required, keep seller-matched payment selection or disable VietQR until that rule is restored.
