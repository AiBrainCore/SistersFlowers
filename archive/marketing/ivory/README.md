# PRIVATE MARKETING ARCHIVE — Ivory

This folder is a private marketing archive. It is not application runtime code.

It preserves the original Ivory marketing-character source data that previously lived in Animation Studio files removed by the decommission. No new character descriptions were written.

## Contents

- `private/CHARACTER_VISUAL_TRAITS.json` — original `CHARACTER_VISUAL_TRAITS`
- `private/IVORY_CREATIVE_PACKAGE.json` — original `IVORY_CREATIVE_PACKAGE`
- `private/sheet-03-design-lock.json` — original Albert sheet 03 design lock
- `private/03_a_clean_studio_style_character_model_sheet_collage.png` — sheet 03 bytes matching SHA-256 `29824c7173b3fe4a581a74bfbb3ba94be4741b71acdaa406ead68dd7925aadd3`
- `private/ivory-s01e01-v17-source-inventory.json` — original inventory file, byte-for-byte
- `private/MANIFEST.json` — source paths, commit, and SHA-256 values

## Boundaries

- Do not import these files from `src/`, admin UI, APIs, workers, or seed scripts.
- Ivory shop assistant code stays in `src/features/ivory` and is separate from this archive.
- Database history, production media stores, buckets, and secrets are not changed by this archive.
- Animation Studio UI, API, worker, and seed scripts are not restored here.
