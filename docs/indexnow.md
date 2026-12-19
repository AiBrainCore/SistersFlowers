# IndexNow

IndexNow notifies participating search engines when public Sisters Flowers URLs are created, updated, or removed.

HTTP 200 or 202 means the submission was accepted. It does not mean the URL was indexed.

## Architecture

- Key file: `public/c4ba2b85967e444a8f233eb3b3e2057b.txt`, served at `https://sistersflowers.vn/c4ba2b85967e444a8f233eb3b3e2057b.txt`.
- URL rules: `src/lib/indexnow/urls.ts`.
- HTTP client: `src/lib/indexnow/client.ts`.
- Durable queue: `IndexNowSubmission` plus `src/lib/indexnow/queue.ts`.
- Admin diagnostics: `/admin/seo`, owner role, same access as Google Shopping.
- Retry drain: existing `/api/cron/notifications` also processes pending IndexNow rows.

Content saves enqueue URLs after the database write succeeds. Enqueue errors are logged and do not fail the save. The IndexNow HTTP call is not part of checkout, payment, or order placement.

Enqueue only stores the row. `/api/cron/notifications` and the owner process button claim rows with a lease. A second worker cannot claim the same row until the lease expires. Identical pending or held URL sets are coalesced. A later change after success creates a new history row.

Build runs `prisma migrate deploy` before the new app starts. Cron uses the new queue only after that deploy finishes.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `INDEXNOW_ENABLED` | production on after approval | Set to `0` to disable. Set to `1` to force on outside production. |
| `INDEXNOW_KEY` | public key above | Optional override |
| `INDEXNOW_ALLOW_NON_PRODUCTION` | unset | Set to `1` only for a controlled non-production send |

Production sending is on unless `INDEXNOW_ENABLED=0`. Outside production it stays off unless `INDEXNOW_ENABLED=1`.

## Safety

Only `https://sistersflowers.vn` public locale URLs are accepted. Query strings are removed. Admin, API, checkout, account, order, voucher, preview, and token URLs are rejected.

The integration does not change canonical URLs, robots.txt, sitemap, hreflang, or redirects.

## Manual submission

An owner can open `/admin/seo`, submit one or more public URLs, submit a predefined group, process pending rows, and retry failed rows.

Do not submit the full sitemap on first activation. Bing has already read the sitemap.

## Activation after approval

1. Deploy the code and additive migration.
2. Confirm the key URL returns HTTP 200, `text/plain`, and the key text.
3. Deploy the activation change. Production sending turns on unless `INDEXNOW_ENABLED=0`.
4. Submit a small set of public URLs. Do not submit the full sitemap on first activation.
5. Check submission status in admin. Later, check Bing Webmaster Tools IndexNow reports when they appear.
6. Leave automatic notifications on for later public content changes.

## Rollback

Set `INDEXNOW_ENABLED` off, or remove the variable, and restart. Public pages keep working. The key file can remain because it is only an ownership proof. The `IndexNowSubmission` table can stay unused.

## Events

| Event | URLs |
| --- | --- |
| Product create or update | Product URLs in all locales, plus home and shop |
| Product price or city availability quick save | Product URLs and shop listings |
| Product delete | Previous product URLs and shop listings |
| Product slug change | Old and new product URLs |
| Journal publish, update, or delete | Journal post URLs and journal index |
| Workshop save or delete | Workshop URLs and workshop index, when the workshop is public |
| Promotion save or delete | Home and shop listings, plus scoped product URLs on save |
| Delivery settings save | Delivery pages |
| Builder settings save or reset | Custom bouquet pages |

Category records do not have their own public URL. Shop filters are query URLs and are not submitted.

## Retry

429, 5xx, and network errors retry with backoff, up to 5 attempts. 400, 403, and 422 are recorded as failures without retry. Attempts are stored so a restart can continue pending work when the cron runs or an owner processes the queue.
