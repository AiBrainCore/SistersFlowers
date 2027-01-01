# Long-card printer module retirement

The legacy Brother two-pass Canva/PDF tool is separate from the handwritten
card add-on, the customer's `cardMessage`, order bills and partner vouchers.
The admin pages, API, translations and printer-only source code are removed in
this change. The two original design files remain temporarily in `public/cards`
because a private archival copy must be verified before they can be deleted.
They must not be served in a production release after retirement.

## Release blockers and sequence

1. Copy `public/cards/templates/ornate-ref.png` and
   `public/cards/jobs/nha-com-full.png` (and any original Canva files kept
   outside this repository) into an access-controlled **private** archive.
   Verify each copy is readable and record its checksum and archive location
   in the private operations record, not in this public repository.
2. Remove those two files from `public/cards` in this PR after confirming
   the archive. They are currently publicly served even without a linked page.
   Redeploying this incomplete PR would leave them accessible.
3. Before any production migration, confirm a database backup and review the
   existing `CardPrintProfile` rows and database permissions. Test the new
   migration on a disposable staging copy. It creates a restricted
   `sf_card_print_archive_20270101` schema, copies the rows, checks the row
   count, then drops the public table atomically. Preserve historical
   migrations. The archive is not exposed through the public Supabase API.
4. After the founder approves production deploy and migration, verify the
   archive count, that `/admin/cards` and `/admin/cards/calibrate` return 404,
   that the upload API no longer performs work, and that both old image URLs
   no longer serve the assets. Check both city roles, order bill PDFs,
   `cardMessage`, checkout, studio orders and vouchers.

Neither the production database nor the public website has been changed by
preparing this PR. No production migration should run until the archival and
release checks are complete. The repository's `npm run build` **does** run
`prisma migrate deploy` and seed; do not use it as an isolated build check
against production credentials.
