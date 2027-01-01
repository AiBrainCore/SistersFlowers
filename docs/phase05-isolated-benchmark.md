# Phase 05: isolated Postgres acceptance probe (2027-01-01)

The local database `sf_perf_02bd` contains **10,501 synthetic orders**, one synthetic item and payment per order, two synthetic branches/sellers/cities, and no copied customer or production data. Migrations were applied to this database only. The executable probe is `scripts/perf-phase05-local.ts`; it refuses database URLs that are not localhost or that name any other database. Nothing in this probe writes to production.

The `pre` calls reproduce the queries in the parent revision (`09aec16`): Reports fetches at most 2,000 complete orders with relations; Dashboard fetches at most 5,000 selected orders plus the complete item aggregate. The `post` calls run the current report summary and 50-row page, and the current Dashboard function (1,000-row cursor batches). For each row count, both sides use the same local dataset and exact inclusive timestamp range; measurements are **one sequential run, not a statistically controlled load test**. The report's pre and post responses intentionally differ: the former is a capped list, the latter a page plus a full-range aggregate. The probe does not run the Next.js server, admin shell, or an authenticated browser session.

`ms` is elapsed function time; `SQL` is Prisma query events and summed query-event durations in ms (parallel queries can overlap); `JSON B` is the sum of serialized Prisma result sizes, **not PostgreSQL wire-protocol bytes**. `peak B` is the largest individual Prisma result. `RSS Δ` is sampled process peak minus pre-call RSS, after a best-effort `gc()`; all operations run in one Node process, so baselines are affected by prior allocations and RSS retention. Database `blks_read × 8192` was **0 bytes for every measured operation** on this warm-cache local database; that counter excludes cache hits and may flush asynchronously. It does not imply zero logical reads. Exact network bytes read/returned and authenticated TTFB remain unmeasured.

| Orders | Operation | ms | SQL (total ms) | JSON B | peak B | RSS Δ B |
|---:|---|---:|---:|---:|---:|---:|
| 2,101 | pre report | 288.43 | 5 (24) | 4,174,178 | 4,174,178 | 97,783,808 |
| 2,101 | post report | 23.74 | 7 (4) | 16,904 | 16,797 | 0 |
| 2,101 | pre dashboard | 100.96 | 5 (20) | 606,789 | 606,768 | 5,636,096 |
| 2,101 | post dashboard | 227.63 | 13 (18) | 606,791 | 288,806 | 48,517,120 |
| 5,101 | pre report | 283.00 | 5 (17) | 4,174,184 | 4,174,184 | 28,573,696 |
| 5,101 | post report | 34.47 | 7 (7) | 16,903 | 16,796 | 0 |
| 5,101 | pre dashboard | 225.92 | 5 (34) | 1,444,026 | 1,444,005 | 26,427,392 |
| 5,101 | post dashboard | 461.31 | 25 (33) | 1,473,197 | 288,806 | 67,936,256 |
| 10,501 | pre report | 295.26 | 5 (17) | 4,174,788 | 4,174,788 | 17,039,360 |
| 10,501 | post report | 7.21 | 7 (6) | 16,906 | 16,797 | 0 |
| 10,501 | pre dashboard | 194.26 | 5 (38) | 1,444,027 | 1,444,005 | 11,538,432 |
| 10,501 | post dashboard | 945.98 | 45 (65) | 3,032,763 | 288,826 | 127,098,880 |

Financial assertions independently recompute paid/deposit report totals, non-cancelled Dashboard revenue, received payments and item quantity from synthetic row definitions. The 2,101-order Dashboard has **1,910 active orders, 198,466,455 VND product revenue, 63,650,000 VND received and 3,819 items** before and after. At 5,101 orders the old cap returns **4,545 active / 478,861,365 VND product revenue / 151,500,000 VND received**, while the new complete result has **4,637 / 488,765,974 / 154,550,000**. At 10,501 the old cap remains **4,545 / 478,861,365 / 151,500,000**, while the new result is **9,546 / 1,031,999,365 / 318,200,000**. Full-range item quantities are 9,273 and 19,092 respectively in both versions. The report's old 2,000-row cap produces 1,333 paid orders at each size; the full-range aggregate yields **1,400 / 3,400 / 7,000 paid orders**, with gross **169,470,000 / 416,670,000 / 876,750,000 VND**.

Complete CSV export read **5,251 Da Nang rows (681,309 CSV bytes)** and **5,250 Da Lat rows (666,048 CSV bytes)**, with unique references and the expected synthetic seller in each row. This includes unbranched legacy orders, scoped by their zone. The export path used 135 Prisma query events per city, max individual serialized result 67,512 / 66,934 bytes and RSS Δ 131,072 bytes per city. The same city predicate is used by count, page and export. Static role/view checks pass for manager, viewer and accountant and forcibly scoped city views; **a real authenticated route test of the CSV access gate and actual seller permissions was not possible** without an isolated staff authentication setup.

No Dashboard query materialized the complete order history in a single Prisma result (maximum individual result 288,826 bytes at 10,501 orders; each order batch is at most 1,000). Total work and retained Node RSS still grow with history, and Dashboard elapsed time regresses against the capped baseline even for 2,101 orders. This is a completeness/bounded-query fix, **not demonstrated TTFB improvement**. A production-like authenticated isolated deployment, repeat samples, network-byte instrumentation, and further query aggregation would be needed before making an end-to-end speed claim.
