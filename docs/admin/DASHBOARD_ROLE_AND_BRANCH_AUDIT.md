# Dashboard role & branch isolation audit

**Branch:** `cursor/dashboard-role-isolation-1ff1` (local — no push until Albert OK)  
**Date:** 2026-12-18 (Asia/Saigon)  
**Decision:** Florist = work board only; Manager = branch finance+ops; Owner = network. Da Lat florist: city orders + city customers; **no Inquiries**.

---

## Confirmed findings (pre-fix)

| Area | Issue |
| --- | --- |
| `admin/page.tsx` | Financial KPIs for all roles; products/customers/vouchers global |
| `listOpsAlerts()` | No cityScope — Da Lat could see Da Nang ops noise |
| Production alerts | Branch-only filter (missed zone-only orders) |
| `orderWhereForCityScope` | `branch OR zone` could match two cities on conflict |
| Inquiries | Florist nav + unscoped legacy rows visible to every city |
| Customers | No city filter; detail showed all cities’ orders |
| “Revenue” | Sum of `deliveryTotal`, not cash collected |

---

## Corrections implemented

1. **Role dashboards**
   - Florist/viewer: operational work board (stage counts, today’s plan, scoped alerts). **No** financial queries.
   - Manager/owner: order value + payments received + outstanding + charts; links only to sections they can access.

2. **Server-side city scope**
   - Canonical `orderCitySlug`: branch city wins; zone only if no branch.
   - `orderWhereForCityScope` / `orderMatchesCityScope` aligned (no branch∪zone double-match).
   - `customerWhereForCityScope`: customers with ≥1 in-scope order.
   - Customer list/detail/delete respect scope; cross-city profile → 404.
   - Inquiries: section min role **manager**; city-scoped filter without null-city leak.

3. **Alerts**
   - `listOpsAlerts({ cityScope, role })` filters orders before `take`.
   - Failed-mail alerts manager+ only.
   - Production alerts use `orderWhereForCityScope`.

4. **Financial labels**
   - Order value ≠ payments received ≠ outstanding (from `OrderPayment` rows).
   - Chart series labeled order value.

5. **URL hardening**
   - `resolveDashCity` still clamps `?city=` to session `cityScope`.
   - Order/customer actions already used `orderMatchesCityScope` (now stricter).

---

## Intentionally shared

- Product **catalog** remains network-wide for manager+ (labeled “Shared network catalog”).
- Owner with `cityScope=both` retains all-cities switch.

---

## Migrations

None. Logic-only + UI.

---

## Remaining risks

- Orders with **no branch and unparseable zone** are invisible to city-scoped staff (owner/`both` can review).
- Customers with **zero orders** hidden from city staff (by design).
- Dashboard order aggregates still capped at 5000 rows in range (pre-existing).
- Mute/sound for production alerts remains device-local.
- Screenshots of live Nhi session need staging after deploy.

---

## Related docs

- `docs/admin/DASHBOARD_PERMISSIONS_MATRIX.md`
- `docs/admin/DASHBOARD_ACCEPTANCE_REPORT.md`
- `docs/orders/ORDER_ALERTS_AND_ACTIVITY_REPORT.md`
