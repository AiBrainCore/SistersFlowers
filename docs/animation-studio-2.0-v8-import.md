# IVORY S01E01 Final Master V8 — import brief (Phase B)

**Do not import or deploy until Albert approves.** No paid fal generation.

## Identity

| Field | Value |
|---|---|
| Series | IVORY — After Hours |
| Season | 01 — The Secret Admirer |
| Episode | 01 — The Black Envelope |
| Version | **V8** (Approved Final Master) |
| Approval date | 2026-12-15 |
| Language | Vietnamese |
| Aspect | 9:16 |
| Target duration | 120s (measure actual from MP4) |
| Submission key | `ivory-s01e01-v8-master` |

## Sources (fal CDN — download once into SF private storage)

- Final master MP4: `https://v3b.fal.media/files/b/0ab68806/vnNobW4hV0ctT58bBc3hQ_output.mp4`
- Thumbnail: `https://v3b.fal.media/files/b/0ab68806/xsdDB5L05J7zf9triX92__first_frame.jpg`
- Compose endpoint: `fal-ai/ffmpeg-api/compose`
- Compose request ID: `01a27a20-c0d4-7492-9aff-ba01c51b2e0c`
- Soundtrack (normalized WAV): `https://v3b.fal.media/files/b/0ab684dd/CZkQ4B6XgDvxDCTwQS2Wi_normalized_audio.wav`
- Music request ID: `01a279a4-7579-7102-b2f8-21453c0bfc93`
- Scene 01:20–01:30 approved clip: `https://v3b.fal.media/files/b/0ab687f2/553ijEDj_juZ7TpY-4ukY_minimax-h3.mp4`

## After import (acceptance)

- Episode exists with `masterVideoAssetId` pointing at permanent SF storage
- Version V8 approval record (Approved ≠ Published)
- Playable + downloadable in admin episode CMS
- Checksum + byte size + measured duration recorded
- **Not** auto-published to site or social

## Implementation note

Phase B adds `AnimEpisodeVersion` + URL import with SSRF guards + idempotent storage keys under `animation/series/ivory/...`. Reuse `storeUploadedAsset` / `downloadFalResult` patterns; never store only fal CDN URLs as the permanent master.
