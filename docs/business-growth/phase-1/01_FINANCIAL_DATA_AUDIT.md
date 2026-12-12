# 01 — Financial Data Audit

Planning document. No production figures are included.

## Data that exists

| Need | Existing field or report | Usable for profit? |
| --- | --- | --- |
| Order product value | `Order.subtotal` | Yes, booked sales value |
| Order total | `Order.deliveryTotal` | Yes, booked total including delivery |
| Delivery fee charged | `Order.deliveryFee` | Yes |
| Courier actual cost | `DeliveryBooking.actualCost` | Yes, when staff records it |
| Delivery margin | payments report: customer fee minus actual cost | Partial; missing cost treated as 0 |
| Payment status | `Order.paymentStatus` | Yes |
| Deposit | `Order.depositAmount`, `OrderPayment.kind` | Partial |
| Payment records | `OrderPayment.amount`, method, kind | Yes, if consistently written |
| Payment intents | `PaymentIntent.amount`, status, paidAt | Yes for online intents |
| Discount / promotion | Promotion percent is applied at checkout; line price snapshot on `OrderItem.price` | Charged amount exists; promotion id is not stored on the order line |
| Refund status | `paymentStatus` can be `refunded` | Status exists; refund amount workflow is not a full ledger |
| Cancellation | `Order.status = cancelled` | Yes |
| City / branch | `Order.branchId` → Branch → City | Yes, when branch is set |
| Channel | `Order.source` (`shop`, `studio`, `workshop`) | Partial; Zalo/phone not separate unless staff sets studio source |
| Addon commission | `OrderItem` partner commission and remit fields | Partial partner economics |
| Workshop revenue | `WorkshopRegistration.totalVnd` and linked order | Yes, booked workshop value |

## Data that does not exist

- Product or recipe cost
- Flower and material inventory quantities
- Supplier prices and purchase orders
- Waste and spoilage
- Labor minutes per order
- Packaging cost
- Payment processing fees
- Fixed costs: rent, wages, utilities, marketing spend
- Tax amounts
- Cash balance
- Marketing attribution on the order

## Report behavior

### Admin dashboard (`src/lib/admin-dashboard-stats.ts`)

- Time zone: Asia/Saigon day bounds.
- Ranges: day, week, rolling 30 days, last 12 months, custom.
- Revenue = sum of `deliveryTotal` for orders whose status is not `cancelled`.
- Unpaid, pending, and deposit orders are included if not cancelled.
- Refunded payment status is not excluded unless the order status is cancelled.
- Query cap: 5000 orders.
- City filter uses branch city, with a zone fallback in `orderCitySlug`.

This is an operations view of booked order value, not collected revenue and not profit.

### Payments report (`src/lib/payments/reporting.ts`)

- Optional city and date filters.
- Cap: newest 2000 matching orders.
- `summarizePaidRevenue` counts only `paid` and `deposit`.
- Deposit rows contribute the order `deliveryTotal`, not only `depositAmount`. That can overstate collected cash for partial payments.
- Cancelled orders are not explicitly excluded from the payments report query.
- Dates are compared as `Date` values supplied by the caller. The report page’s date handling should be confirmed before using CSV as accounting output.
- Receiving account text may include account identifiers. Exports used for planning must not copy those identifiers into shared documents.

## KPI readiness

| KPI | Can calculate now? | Limitation |
| --- | --- | --- |
| Booked revenue | Yes | Not the same as collected cash |
| Collected payments | Partially | Deposit summary uses order total |
| Average order value | Yes, on booked totals | Same definition issue |
| Delivery margin | Partially | Missing actual cost becomes 0 |
| Gross profit | No | No product cost |
| Contribution margin | No | Missing variable costs |
| Operating profit | No | Missing fixed costs |
| Order profitability | No | Missing cost snapshot |
| Branch profitability | Revenue only | No cost allocation |
| Promotion profitability | No | Discount amount and cost not stored together |
| Refunds and cancellations | Counts/status only | Not a reconciled money ledger |
| Customer lifetime value | Not stored | Could be derived later from paid orders linked to a customer |
| Repeat purchase rate | Not stored | Could be derived later from customer order history |
| Waste rate | No | No waste records |
| Cash flow | No | No cash ledger |

## Recommended measurement rules before any dashboard rebuild

1. **Booked value:** non-cancelled order totals.
2. **Collected value:** sum of confirmed `OrderPayment` amounts, minus refunds.
3. **Deposit:** count only the deposit actually received until the balance is paid.
4. **Delivery margin:** only orders with a recorded courier cost; otherwise mark unknown.
5. **Profit:** only after cost snapshots exist. Do not invent costs.

Historical order amounts must remain unchanged. Any future cost snapshot should be stored beside the order, not by rewriting old sell prices.
