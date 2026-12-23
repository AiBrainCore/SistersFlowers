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

Existing VietQR accepts an ACB account when the bank BIN is `970416`. No ACB account number is stored in this repository. Activation requires an owner, a password confirmation, a TNHH `sellerId`, and verification.

## Rollback

Do not roll production back to the pre-#431 payment fallback. That code can send Da Nang payments to the Da Lat household account. If a rollback is required, keep seller-matched payment selection or disable VietQR until that rule is restored.
