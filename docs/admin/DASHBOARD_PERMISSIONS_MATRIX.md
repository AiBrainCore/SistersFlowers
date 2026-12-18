# Dashboard permissions matrix

**Approved:** Albert + Da Lat manager (2026-12-18 Asia/Saigon)  
**Branch:** `cursor/dashboard-role-isolation-1ff1`

| Capability | Viewer | Florist | Manager | Owner |
| --- | --- | --- | --- | --- |
| Work plan / WAITING·MAKING·READY | ✅ read | ✅ | ✅ | ✅ |
| Operational + production alerts (city-scoped) | ✅ | ✅ | ✅ | ✅ |
| Status changes | ❌ | ✅ | ✅ | ✅ |
| City orders list / detail | ✅ scoped | ✅ scoped | ✅ scoped | ✅ |
| City customers (via orders) | ❌ | ✅ scoped | ✅ scoped | ✅ |
| Inquiries menu | ❌ | ❌ | ✅ | ✅ |
| Order value / payments received / outstanding | ❌ | ❌ | ✅ city | ✅ network |
| Avg order value / charts | ❌ | ❌ | ✅ | ✅ |
| Products count (shared catalog) | ❌ | ❌ | ✅ | ✅ |
| Vouchers / reports / catalog edit | ❌ | ❌ | ✅ | ✅ |
| Staff / shopping / B2B | ❌ | ❌ | ❌ | ✅ |
| Switch city chip | only if `cityScope=both` | same | same | same |

`cityScope` values: `dalat` | `danang` | `both`. Query `?city=` cannot expand beyond session scope.
