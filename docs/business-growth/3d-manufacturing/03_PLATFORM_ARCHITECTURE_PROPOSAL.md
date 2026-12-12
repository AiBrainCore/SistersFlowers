# 03 — Platform Architecture Proposal

Future capability only. Do not add these models until a first production test is approved.

## Placement

Keep the current modular application. A manufacturing area can sit beside catalog, orders, customers, and finance, with its own product types and job records.

Possible later records:

- manufacturing product
- model file and version
- license and authorship
- bill of materials
- print job and queue position
- printer asset
- material stock
- quality result and waste
- quote for custom or bulk work

## Digital production record

Each manufactured item should eventually record:

- STL or 3MF file and version
- authorship and commercial-use license
- material, color, and weight
- print duration and energy estimate
- design and labor time
- failure rate and quality result
- actual cost, selling price, and contribution
- compatible printers and print settings

## Relationship to current commerce

A flower order may later include a manufactured add-on. The flower line price stays on the network price rules. The manufactured item needs its own cost and price record.

B2B manufacturing quotes should not change Sisters Flowers catalog city prices.

## What not to build yet

- printer fleet control
- parametric generation pipeline
- customer 3D preview
- marketplace sync
- separate microservice platform

Those become useful after the first products, files, and costs are real.
