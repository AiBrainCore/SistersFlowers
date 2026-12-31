# GMC quality optimization

Audit date: 31 December 2026. This note records findings only. Existing catalog photos were not replaced, legal pages were not edited, and nothing was deployed.

## Photo duplicates

Each catalog product stores one photo as `main.webp` and the same photo as `main.jpg`. The live Vietnamese Merchant feed currently sends the WebP as `image_link` and the JPEG as `additional_image_link` for all 578 offers. Those two files are the same frame. The JPEG fallback stays in storage and on the site.

The only product with real extra frames is the decorated Christmas tree. The product page shows four shots. The feed currently adds only the JPEG copy of shot 01, not shots 02–04.

## Higher-resolution originals

No larger originals were found in `import/`, `archive/`, Git history, or the public `catalog` bucket. Sampled folders contain only the WebP/JPEG pair. One congratulatory-stand folder has `main.webp` and no JPEG.

Of 578 feed photos, the stored files measure as follows. A shorter side of 1048 px or less is a size bucket, not an automatic Google high-resolution failure.

| Check | Count |
| --- | --- |
| Both sides at least 500 px | 578 |
| At least one side above 1024 px | 576 |
| Both sides above 1024 px | 349 |
| At least one side above 1048 px | 576 |
| Both sides above 1048 px | 349 |
| Shorter side 1048 px or less | 229 |
| Of those 229, longer side above 1024 px | 227 |
| At least one side at least 1500 px | 351 |
| Both sides at least 1500 px | 56 |

180 of the 229 shorter-side photos are 960×1280, so one side is already above 1024 px. Only `SF-1852` at 720×960 and `SF-1859` at 658×978 have both sides at or below 1024 px. The smallest shorter side is 592 px, so every current photo already meets Google’s 500×500 rule that starts on 31 January 2027.

Google’s published wording is not one threshold:

- Minimum technical size for Merchant images becomes 500×500 px on 31 January 2027. Google also recommends about 1500×1500 px.
- Valuable-content help says images with more than 1024 pixels are high resolution, without saying whether that means one side or both.
- Store Quality says high-resolution website images are more than 1048 pixels, again without naming the shorter side.

A 960×1280 photo therefore cannot be classed as failing every Google high-resolution reading. It does sit below the 1500×1500 recommendation.

## Website images versus stored files

The Merchant feed uses the stored file URL. Product pages use Next.js `/_next/image`, with a largest configured width of 1600 px.

Measured on the live site:

| Source | Stored file | `/_next/image` at 828 px wide | at 1080 or 1600 |
| --- | --- | --- | --- |
| SF-0019 bouquet | 960×1280 | 828×1104 | 960×1280 |
| SF-0391 basket | 1800×2400 | 828×1104 | 1080×1440 or 1600×2133 |

A crawler that downloads a mid-size responsive variant can see a smaller image than the stored master. Open Graph and JSON-LD still point at the stored file. This audit does not prove which URL Store Quality measures.

## Lanczos trial

Ten lower-resolution photos were upscaled 2× with Lanczos, then scaled back for comparison. Pixel counts rose above the 1048 px line. File size grew about 4–5×. Colour, shape, and composition stayed the same, and the scaled-back image matched the source. No new petal detail appeared. Mass upscaling is not recommended until this trial is reviewed. Paid super-resolution was not used.

## Return policy

The five storefront languages currently say confirmed fresh flowers are not returned, exchanged, or refunded, and that a wrong or damaged delivery can receive a studio remedy. The policy does not state a claim deadline, return method, or who pays return costs.

Google Merchant Center can record “defective products only”. Store Quality ignores a default policy of `NO_RETURNS` or `DEFECTIVE_ONLY`, so that setting would not improve the return-cost score. A 14-day change-of-mind return is not required for this flower business.

Vietnam Consumer Protection Law 19/2023 Article 37 requires distance sellers to publish return conditions, method, and process. Decree 248/2026 Article 14, in force from 1 July 2026, requires an online-ordering platform that sells goods to publish return conditions, deadline, process, method, and each party’s costs. The footer links a Ministry of Industry and Trade notification badge. The public notification page did not return readable policy text in this audit, so a later update of that filing was not confirmed.

Proposed later edits, not made now:

- Keep no returns for change of mind on fresh flowers.
- Accept justified claims for obvious defects, the wrong product, or delivery damage caused by Sisters Flowers.
- Make those accepted claims free for the customer.
- Add the missing deadline, process, method, and cost statements in all five languages, and align Terms.
- Change Merchant Center only after the website text matches.

## Customer Reviews

The storefront loads merchant `5905263409` with region `VN` and position `RIGHT_BOTTOM`. The Google iframe loads. The wrapper Google inserts can stay 0×0 when no store rating is shown. No code defect was confirmed, so the integration was left unchanged.

## Code in this change

- Merchant `additional_image_link` lists only real extra frames.
- Storefront pages send `max-image-preview: large` for Search previews and `max-image-size:large` for Merchant image use.
- New admin uploads and future folder imports keep a high-resolution WebP/JPEG master, up to a 4096 px long edge, without the old ~180 KB squeeze. Uploads stay capped at 10 MB, and a stored master is rejected or recompressed if it would exceed Google’s 16 MB image limit.
- The stored master is the high-resolution source. Visitors still receive Next.js responsive sizes. The original camera file is not kept as a third object.
- Admin product photo fields recommend a shorter side of at least 1600 px in all five admin languages.
