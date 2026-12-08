# Long gift cards (600 × 210 mm) — two-pass Legal print

Admin: `/admin/cards` · Calibration: `/admin/cards/calibrate`

## Principle

One physical sheet **210 × 600 mm**. Design is authored in a **600 × 210 mm** coordinate system with a deliberate **empty centre gap** (default 30 mm).

**Never** draw a continuous frame, line, or text across the gap. Ornate style is **one long plaque interrupted by the gap**: outer scallops + top/bottom rails that **open toward the centre** (not two closed stamp frames). The centre strip stays paper white so feed misalignment does not show a broken join.

Printing uses **two Legal-sized PDFs** (≤ 215.9 × 355.6 mm), not one 600 mm page marked as Legal (Brother would shrink it).

1. Feed short edge (design `x = 0`) → print pass 1 (left block only).  
2. Rotate the sheet **180° in plane, same face up** → feed the opposite short edge → print pass 2 (right block, PDF oriented for that feed).

## Stage 1 (this PR)

- In-browser templates + preview + overflow warnings  
- Download pass 1 / pass 2 PDFs  
- Calibration PDFs + mm offsets per printer/host  
- **No** cloud → printer RAW:9100

## Canva print — two variants (recommended)

**Admin UI:** `/admin/cards` → **Canva print (two variants)**

1. **Single pass — 210 × 355 mm** (printer max): one PDF, one feed. A full 600 mm Canva design is **scaled down** to fit.
2. **Two passes — full 210 × 600 mm**: upload → **pass1 + pass2** (each page 210 × 355). One physical **210 × 600 mm** sheet, two feeds, 180° same-face turn — **real size**, no shrink.

CLI sample (dev):

```bash
npm run cards:export-canva-sample
```

Uses `public/cards/jobs/nha-com-full.png`. Gap may be **0 or 1 mm**; near-seamless joins need a physical Brother test — continuous frames/text will still be cut at the split.

## Physical verification still required

PDF page size is asserted in tests. Registration on Brother DCP-T430W must be confirmed with real paper after calibration.
