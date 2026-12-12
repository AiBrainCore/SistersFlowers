# 05 — Finance Module Proposal

P0 planning proposal. Not approved for implementation.

## Purpose

Show whether the business earns money, by order, product, and studio. Sell prices stay network-wide. Costs may differ by city.

## Proposed modules, in dependency order

| Module | Purpose | Depends on |
| --- | --- | --- |
| Cost catalog | Materials, packaging, labor rates | Founder cost list |
| Product costing | Recipe cost per sellable product or size | Cost catalog |
| Order cost snapshot | Cost frozen when the order is accepted | Product costing |
| Profit analytics | Margin by product, category, promotion | Cost snapshots |
| Branch P&L | Studio result | Costs plus expense allocation |
| Flower inventory | Quantities on hand | Cost catalog |
| Suppliers and purchasing | Buy planning | Inventory |
| Waste | Spoilage and loss | Inventory |
| Cash flow | Cash in and out | Payments plus expenses |
| Marketing ROI | Spend versus attributed orders | Spend plus attribution |
| Forecast | Simple forward view | Stable historical actuals |
| 3D job costing | Material, time, printer-hour profit | Separate manufacturing records |

## Order economics to capture later

For each accepted order, store a cost snapshot:

- flowers and materials
- direct labor
- packaging
- delivery subsidy, meaning courier cost above or below the customer fee
- payment fees when known
- contribution after those variable costs

Fixed costs and tax stay outside the order snapshot and belong in branch P&L.

## What not to do

- Do not restore city sell prices.
- Do not rewrite historical sell amounts.
- Do not treat the illustrative 35% contribution example as an actual Sisters Flowers result.
- Do not let AI change prices or post financial entries.

## First useful version

A staff-entered cost sheet for a small set of best sellers, plus a report that compares charged line revenue with that cost. Inventory, purchasing, and forecasting come after the cost sheet is trusted.
