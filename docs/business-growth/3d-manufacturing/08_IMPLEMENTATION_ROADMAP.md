# 08 — 3D Implementation Roadmap

Documentation and validation first. No code, migrations, purchases, or deploys in this phase.

## Before equipment

- Confirm TNHH timing and registered activities.
- Confirm Da Nang production conditions.
- Choose the first three product families to test.
- Collect real filament, electricity, labor, and failure assumptions.
- Ask a small set of flower buyers and local businesses whether they would buy the first items.
- Exclude unsafe categories from the first range.

## First production test

- 1–2 printers.
- A short list of personalized flower add-ons and one hospitality item.
- Manual job log: file, grams, hours, failures, cost, price.
- Sell only what can be made to the promised date.

## After the first paid jobs

- Keep products with healthy contribution per printer-hour.
- Drop slow low-contribution items.
- Add printers only when the queue and payback justify them.

## Later platform work

Only after the manual process is stable:

- model library
- job queue
- material stock
- job costing
- B2B quotes
- optional customer preview

## Architecture invariants

Preserve ONE BRAND — ONE PRICE, historical flower order amounts, guest checkout, five locales, and current production behavior. Manufacturing records should extend the platform rather than replace it.
