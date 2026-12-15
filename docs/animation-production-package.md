# Animation production package (`sf-production-package-v1`)

Finished episodes are produced **outside** Sisters Flowers (ChatGPT + fal.ai MCP or other tools), then imported into Animation Studio for preview and site publishing.

Import never calls paid AI providers and never publishes automatically.

## Manifest

```json
{
  "version": "sf-production-package-v1",
  "seriesSlug": "ivory",
  "seasonNumber": 1,
  "episodeNumber": 1,
  "episodeSlug": "episode-01",
  "durationSec": 120,
  "primaryLocale": "vi",
  "titles": {
    "en": "The Black Envelope",
    "vi": "Phong bì đen",
    "ru": "Чёрный конверт",
    "ko": "검은 봉투",
    "zh": "黑色信封"
  },
  "synopses": {
    "en": "Optional",
    "vi": "",
    "ru": "",
    "ko": "",
    "zh": ""
  },
  "files": [
    {
      "role": "master",
      "path": "master.mp4",
      "mimeType": "video/mp4",
      "sha256": "<64-hex lowercase>",
      "byteSize": 1234567
    },
    {
      "role": "part",
      "path": "part-01.mp4",
      "mimeType": "video/mp4",
      "sha256": "<64-hex>",
      "byteSize": 400000,
      "partNumber": 1,
      "durationSec": 40,
      "titleEn": "Part 1",
      "titleVi": "Phần 1",
      "titleRu": "Часть 1",
      "titleKo": "1부",
      "titleZh": "第 1 段"
    },
    {
      "role": "poster",
      "path": "poster.jpg",
      "mimeType": "image/jpeg",
      "sha256": "<64-hex>",
      "byteSize": 120000
    },
    {
      "role": "subtitle",
      "path": "subs.vtt",
      "mimeType": "text/vtt",
      "sha256": "<64-hex>",
      "byteSize": 2048
    }
  ],
  "provider": {
    "requestIds": ["01a278fd-1d23-7780-b2b3-46abd7f27266"],
    "modelIds": ["fal-ai/wan/v2.2-a14b/image-to-video/turbo"],
    "actualCostMicros": 50000
  }
}
```

## Rules

- Exactly one `master` file (`video/mp4`).
- Optional `part` files (short cuts of the same episode).
- Optional `poster`, `thumbnail`, `subtitle` (`text/vtt` / `application/x-subrip`), `script`, `source`.
- Max file size 80 MB each.
- Checksums must match file bytes (`sha256`, `byteSize`).
- Idempotent key = SHA-256 of the manifest JSON string. Re-importing the same manifest is a no-op.
- Episode duration may be 5–600 seconds (IVORY S01E01 master target: 120s with three ~40s parts).

## Admin UI

`/admin/animation/series/{id}/production-import`

## Publishing

1. Import → episode `publishStatus=ready`
2. Owner previews master via admin asset URL
3. Owner presses **Publish to site**
4. Public routes: `/{locale}/series/ivory` and `/{locale}/series/ivory/1/1`

Only assets with `visibility=published` linked to a published episode are served from `/api/series/media/{id}`.
