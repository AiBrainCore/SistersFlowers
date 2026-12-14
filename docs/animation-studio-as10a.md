# AS-10A private character image import

Private PNG packs stay outside Git. Import copies verified files into private Animation Studio storage and leaves every image as a candidate.

## Checks

- The source directory must be outside the repository.
- Each file must be a PNG. SHA-256 is computed from the stored bytes.
- When `manifest.json` lists an asset hash, a mismatch or a missing listed file rejects the import.
- The five cast keys must already exist: Ivory, Rosie, Mochi, Romeo, and Cookie. Import does not create, rename, or rewrite character rows.
- Original images under `legacy_v1/<character>/` map to that character and stay unapproved.
- Candidate boards stay unassigned until the owner assigns a character.
- Import requires the confirmation `IMPORT_PRIVATE_IMAGES`.
- The same package hash returns the existing import.

## Review

Administration shows originals and candidates with private previews. The owner can assign a character, then approve or reject that reference. Approval selects the character reference only. It does not approve the file for general media use and does not approve the other candidates.
