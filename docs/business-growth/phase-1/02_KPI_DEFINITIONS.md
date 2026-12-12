# 02 — KPI Definitions

Proposed definitions for founder approval. Not implemented.

| KPI | Proposed definition | Source when available |
| --- | --- | --- |
| Net Revenue | Collected product and delivery payments, minus refunds, in the selected Asia/Saigon period | OrderPayment, refunds |
| Gross Profit | Net product revenue minus product cost of goods sold | Future cost snapshots |
| Contribution Margin | Gross profit minus other variable costs: packaging, direct labor, payment fees, delivery subsidy | Future cost records |
| Operating Profit | Contribution margin minus allocated fixed costs | Future expense records |
| AOV | Collected order value divided by paid order count | Payments |
| Conversion Rate | Paid orders divided by qualified sessions | Analytics, not currently stored |
| CAC | Marketing spend divided by new paying customers | Marketing spend, not stored |
| CLV | Collected margin from a customer over a defined period | Customer orders plus costs |
| Repeat Purchase Rate | Customers with 2+ paid orders divided by customers with at least 1 paid order | Customer order history |
| B2B MRR | Recurring contracted monthly value that is active | Future contract records |
| Waste Rate | Cost of discarded materials divided by materials used | Future waste records |
| Delivery Margin | Delivery fees collected minus recorded courier cost | Existing fields, unknown when cost missing |
| Revenue per Employee | Net revenue divided by active staff count | Needs headcount input |
| Profit per Branch | Branch contribution after direct and allocated costs | Future |
| Cash Flow | Cash received minus cash paid in the period | Future cash records |
| Printer-hour profit | Contribution from a print job divided by printer hours | Future 3D records |

## Reporting cuts

City, branch, period, product, category, customer segment, channel (`shop`, `studio`, `workshop`), and later 3D product family.

## Guardrails

- Do not present booked unpaid totals as cash received.
- Do not mix Da Lat and Da Nang costs if local costs differ. Sell prices remain network prices.
- Promotion reporting should use the charged line price, not rewrite history.
