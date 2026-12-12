# Phase 1 — Business Growth and Financial Intelligence

**Status:** planning only. No application code, production data, migrations, or payments were changed.  
**Date:** 2026-12-12 (Asia/Saigon)  
**Source of truth:** current repository plus the 2026-12-12 knowledge-transfer audit. Production order totals were not read.

## Conclusion

Sisters Flowers can already record orders, payment status, delivery fees, and courier actual cost. It cannot yet calculate product cost, gross profit, contribution margin, branch P&L, waste, or customer lifetime value from stored business data.

The next commercial step is to measure profit before adding large new sales systems. ONE BRAND — ONE PRICE, guest checkout, historical order amounts, five locales, and the current legal seller identity stay unchanged.

## What exists

| Area | Current capability | Gap |
| --- | --- | --- |
| Revenue view | Admin dashboard sums `deliveryTotal` for non-cancelled orders | Includes unpaid orders; not collected cash |
| Payments report | Paid/deposit summary, delivery margin, CSV | No product cost, no refund adjustment detail |
| Customers | Profile, orders, guest and registered buyers | No dates, preferences, CLV, or consent fields |
| B2B | Hotel/wedding inquiry pages, hotel fields on orders | No company account, quote, contract, or recurring order |
| Marketing | GTM container bootstrap | No ecommerce events, UTM, or purchase attribution in app code |
| 3D | None in the flower platform | Founder intends a Da Nang manufacturing line after TNHH registration |

## Recommended next implementation phase

After founder review, the first build phase should be **Finance and Profit Intelligence V1 data design**, still without changing live prices:

1. Define KPI formulas.
2. Separate booked order value from collected payments.
3. Add cost inputs only after the founder confirms which costs staff can actually record.
4. Keep reporting read-only until definitions are approved.

3D manufacturing should be planned in parallel as a separate revenue line, starting with demand and unit-economics validation, not a full factory system.

## What this phase does not claim

Dashboard scores in the strategy note are judgment, not measured performance. Example margins, B2B package prices, and printer payback figures are proposals. Actual turnover, wages, rent, and profit are unknown until the founder provides them or authorizes a read of production aggregates.
