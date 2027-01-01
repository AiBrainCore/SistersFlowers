# Phase 05: isolated Postgres acceptance probe (2027-01-01)

The local database `sf_perf_02bd` contains **10,501 synthetic orders**, one synthetic item and payment per order (plus a later second COD confirmation test payment), two synthetic branches/sellers/cities, and no copied customer or production data. Migrations were applied to this database only. The executable probe is `scripts/perf-phase05-local.ts`; it refuses database URLs that are not localhost or that name any other database. Nothing in this probe writes to production.

The initial `pre` calls below reproduce the queries in the parent revision (`09aec16`): Reports fetches at most 2,000 complete orders with relations; Dashboard fetches at most 5,000 selected orders plus the complete item aggregate. The initial `post` calls ran the Phase 05 Dashboard before the follow-up optimization (1,000-row Prisma cursor batches). For each row count, both sides used the same local dataset and exact inclusive timestamp range; measurements were **one sequential run, not a statistically controlled load test**. The report's pre and post responses intentionally differ: the former is a capped list, the latter a page plus a full-range aggregate. The probe does not run the Next.js server, admin shell, or an authenticated browser session.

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

In this **initial** run, no Dashboard query materialized the complete order history in a single Prisma result (maximum individual result 288,826 bytes at 10,501 orders; each order batch was at most 1,000). Total work and retained Node RSS grew with history, and Dashboard elapsed time regressed against the capped baseline. The follow-up below supersedes this performance conclusion.

## Follow-up: eliminate per-order Intl allocation and relation query fan-out

The optimized function reuses date formatters and reads 1,000-order keyset pages with one parameterized SQL query per page. The SQL selects branch city and per-order payments in the bounded page; **the existing JavaScript COD deduplication, paid amount, delivery fee, outstanding balance, city bucket and item aggregate formulas remain in place**. Staff city scope is forced before either SQL or the item aggregate; the SQL agrees with the existing Prisma city predicate on branch-first and branchless-zone fallback cases. Synthetic fixtures add a tied timestamp across a page boundary and a historical COD + later confirmation (the extra payment changes received totals by 300,000 VND). Accordingly, these results must be compared *within this follow-up run*, not numerically mixed with the earlier fixture run.

| Orders | Capped pre dashboard: ms / SQL / RSS Δ B | Optimized complete dashboard: ms / SQL (total ms) / JSON B / peak B / RSS Δ B |
|---:|---|---|
| 2,101 | 113.66 / 5 / 5,505,024 | 46.26 / 4 (23) / 575,545 / 273,998 / 917,504 |
| 5,101 | 181.98 / 5 / 18,329,600 | 103.62 / 7 (63) / 1,397,137 / 273,998 / 2,359,296 |
| 10,501 | 179.85 / 5 / 11,366,400 | 170.02 / 12 (97) / 2,876,009 / 273,998 / 4,849,664 |

These are paired measurements in one process, not HTTP TTFB. The old **complete** 1,000-row Prisma loader was also re-run against the same 10,501 orders three times, paired with the optimized function and independently checked for *all* financial fields and both city counts:

| Repeat | Previous complete: elapsed ms / queries / SQL ms / RSS Δ B | Optimized complete: elapsed ms / queries / SQL ms / RSS Δ B |
|---:|---|---|
| 1 | 372.19 / 45 / 46 / 2,416,640 | 173.99 / 12 / 107 / 4,849,664 |
| 2 | 375.11 / 45 / 52 / 1,630,208 | 178.20 / 12 / 107 / 4,718,592 |
| 3 | 373.79 / 45 / 52 / 1,581,056 | 178.87 / 12 / 107 / 6,946,816 |

The median elapsed time fell from **373.79 to 178.20 ms**; query events fell from 45 to 12, but **summed SQL duration increased** from 46–52 ms to 107 ms (the SQL now composes payment JSON in the database). Result JSON across the full run fell from 3,032,901 to 2,876,009 bytes; the largest individual result fell from 288,936 to 273,998 bytes. Warm paired runs have **higher measured incremental RSS for the optimized function**, despite much lower RSS Δ in the full sequential cold-ish run; RSS is process-history-sensitive and these numbers do not establish an isolated memory advantage. Physical-read counter remained 0 (warm cache). City-specific financial parity and a deliberately conflicting requested/staff city were checked separately. No entire order history is held in one Prisma result.

The follow-up probes are not an authenticated app TTFB test; network payload bytes, concurrent-write snapshot consistency across pages, performance with substantially more than 10,501 orders, and production-like database latency remain unmeasured.
