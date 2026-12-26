# 17 — Future Roadmap

Proposed only. These are not founder commitments or deadlines.

## Immediate priorities — PROPOSAL

1. Confirm production `ADMIN_SECRET` and `ADMIN_PASSWORD` are set and not fallbacks.
2. Reduce public deploy-log exposure.
3. Keep production SHA aligned with main after each merge.
4. Decide whether to merge or close #252, #168, and #5.
5. Manually verify one VietQR order confirmation path in a controlled test, without exposing customer data.
6. Correct remaining city-price copy if founder agrees it is stale.

## Next 30 days — PROPOSAL

- Rebase or close enrich-only-new work.
- Fix fill-blurbs environment loading if still needed on the Mac workflow.
- Align homepage JSON-LD and Merchant TSV with promotion sale prices.
- Document and test backup restore.
- Fill legal registration fields when certificate details are available.
- Confirm Da Nang local inventory in Merchant Center; the owner confirmed GBP restoration on 27 December 2026.

## Next 90 days — PROPOSAL

- payOS only after merchant approval, signature verification, and a live test plan.
- Customer order history improvements for registered users.
- Optional member benefits that were described as news, updates, discounts, and coupons — coupons are currently a non-goal of the pricing roadmap and need a separate decision.
- Operational dashboard for unpaid intents older than 24 hours is partly present via ops alerts; verify staff actually use it.

## Next 6 months — PROPOSAL

- E-invoice provider after legal entity decision.
- Cost and margin tracking.
- Staging environment.
- Rate limiting and tighter tracking-token policy if abuse appears.
- Workshop payment automation if volume requires it.

## Next 12 months — PROPOSAL

- Additional payment rails if overseas card demand is confirmed.
- Grab API only if manual booking becomes the bottleneck.
- Third location only after founder decision; none is approved in repo.

## Long-term vision — PROPOSAL

A two-city handcrafted studio brand with reliable prepaid ordering, consistent network pricing, local promotions, and later company registration. Expansion beyond current studios is not an approved plan in the repository.

## Separation

| Kind | Examples |
| --- | --- |
| Approved and shipped | ONE PRICE, promotions, server delivery fee, VietQR prepaid |
| Work in progress | Open PRs #252, #168 |
| Historical proposals | Payments V1 later rails, Grab API, e-invoice |
| Agent recommendations | Items in this file |
| Unconfirmed ideas | Franchise, extra cities, coupon engine |
