# 07 — Prioritized Growth Backlog

Planning only. Complexity is relative: S, M, L. No dates are commitments.

## P0 — measure and protect

### Confirm security configuration
- Business purpose: protect admin and customer operations before traffic grows.
- Existing: staff login and signed cookie.
- Missing: verified production configuration review.
- Benefit: lower risk of unauthorized admin access.
- Dependencies: founder or operator access to production settings.
- Complexity: S
- Risks: exposing secrets during review.
- Acceptance: written confirmation that fallbacks are unused.
- Founder approval: yes, for production inspection.

### Separate booked revenue from collected cash
- Business purpose: stop treating unpaid orders as earned money.
- Existing: dashboard booked totals; payments report paid/deposit filter.
- Missing: collected-cash definition and deposit handling.
- Benefit: trustworthy sales baseline.
- Dependencies: KPI approval.
- Complexity: M
- Risks: historical reports will change meaning if labels stay the same.
- Acceptance: dashboard labels booked vs collected; deposits count received amount only.
- Founder approval: yes, for KPI definitions.

### Cost sheet for priority products
- Business purpose: see which products earn margin.
- Existing: sell prices only.
- Missing: material, labor, and packaging costs.
- Benefit: promotion and catalog decisions based on margin.
- Dependencies: founder cost inputs.
- Complexity: M
- Risks: guessed costs would mislead pricing decisions.
- Acceptance: approved cost fields and a read-only margin view for selected products.
- Founder approval: yes.

## P1 — sell more of what already exists

### Conversion measurement
- Business purpose: know whether visits become orders.
- Existing: GTM bootstrap.
- Missing: ecommerce events, UTM capture, purchase attribution.
- Benefit: campaign decisions based on orders.
- Dependencies: analytics access.
- Complexity: M
- Risks: tracking without a privacy notice update.
- Acceptance: add-to-cart, checkout, and paid purchase events are defined and verified.
- Founder approval: yes.

### Inquiry pipeline for hotels and weddings
- Business purpose: turn existing inquiry pages into follow-up sales.
- Existing: Inquiry records and admin list.
- Missing: owner, next action, quote status.
- Benefit: fewer lost B2B and event leads.
- Dependencies: staff workflow agreement.
- Complexity: M
- Risks: extra admin work if the pipeline is unused.
- Acceptance: each inquiry can show status, owner, and next date.
- Founder approval: yes.

### Christmas, Tết, Valentine, and 8 March readiness
- Business purpose: capture seasonal demand with current catalog and promotions.
- Existing: Christmas products, promotions, workshops.
- Missing: measured campaign plan and stock plan.
- Benefit: higher seasonal order value.
- Dependencies: studio capacity.
- Complexity: S for planning
- Risks: promoting products with unknown margin.
- Acceptance: approved offer list and fulfilment capacity.
- Founder approval: yes.

## P2 — retention and recurring revenue

### Customer dates and reorder
- Business purpose: repeat purchases without paid reacquisition.
- Existing: customer order history.
- Missing: consent, dates, reorder.
- Benefit: higher repeat rate.
- Dependencies: privacy rules.
- Complexity: L
- Risks: unwanted messages.
- Acceptance: reminders only for consenting customers; guest checkout unchanged.
- Founder approval: yes.

### B2B quotes and recurring orders
- Business purpose: weekly hotel, restaurant, and office demand.
- Existing: inquiries and studio orders.
- Missing: quotes, contracts, schedules.
- Benefit: more predictable revenue.
- Dependencies: cost model and package design.
- Complexity: L
- Risks: underpriced contracts.
- Acceptance: a quote can become scheduled orders without changing network catalog prices.
- Founder approval: yes.

### International payment options
- Business purpose: let overseas buyers pay.
- Existing: VietQR live; card and PayPal are stubs.
- Missing: legal and commercial eligibility for the current seller.
- Benefit: fewer abandoned international checkouts.
- Dependencies: provider eligibility, fees, and TNHH timing.
- Complexity: L
- Risks: activating a method the seller cannot legally or operationally support.
- Acceptance: written provider decision before any activation.
- Founder approval: yes.

## P3 — 3D manufacturing planning

See `docs/business-growth/3d-manufacturing/`. Do not build the factory system before demand and unit economics are checked. Personalized add-ons beside flowers are the first commercial test after the legal entity and production setup allow it.
