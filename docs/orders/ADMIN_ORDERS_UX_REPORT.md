# Admin orders and order details UX

**Branch:** `cursor/admin-orders-ux-1ff1`  
**Date:** 2026-12-24 (Asia/Saigon)  
**Scope:** `/admin/orders` cards and `/admin/orders/[id]`. No payment architecture, seller assignment, or production data changes.

## Audit

- Order cards showed the remaining amount in small type near the photo. The photo was a 64px thumbnail. Status, fulfillment, view, and cancel sat in the top-right corner.
- Order details split products and money across a wide empty gap. Bill was a separate card with the hint “Built from this order. Change items or prices on the order.”
- Payment actions used technical labels: Remain, Balance method, Balance received, Save method.
- `DL-261209-003` shows “The seller for this order is not confirmed.” That order has no `sellerId` and no `sellerSnapshot`. Opening the page tries to create a VietQR, and `createPaymentIntentForOrder` refuses because the order seller is missing. 56 older studio orders also have no seller id or snapshot. This change does not assign sellers to those orders.

## What changed

- Cards show the order total at 22px on desktop, with Fully paid, Paid / Amount due, or Awaiting payment.
- The product photo fills the right side of the card. Controls stay in the main column. The progress bar stays under that column.
- Order details use one Order & Payment block: products, totals, payment actions, View bill, and Download PDF.
- Fully paid orders hide QR, method selection, and confirm buttons.
- Payment method saves when the selection changes. Saving the method does not mark money as received.
- New VietQR is not shown when the order seller or snapshot is missing. Recording a received payment can still be done as cash.
- Labels are updated in vi, en, ru, ko, and zh.

## Local measurements

Same local order `DL-261224-003`:

| View | Before | After |
| --- | --- | --- |
| Card at 1280px | 160.3px | 132.3px |
| Card at 390px | 197.2px | 207.1px |
| Paid detail Order & Payment at 1280px | Items/Payment 1897px plus Bill 147px on a due order; paid layout was not measured before | 164.5px |
| Due detail page at 1280px | 2839px | 2076px |

## Remaining

- At 390px the card is about 10px taller than before because the larger price sits on its own row.
- A due order with two VietQR codes is still tall. The codes are required to collect the deposit and the balance.
- Historical orders without a seller stay without a seller. New QR codes are not created for them.
