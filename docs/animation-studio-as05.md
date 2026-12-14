# Animation Studio AS-05 — IVORY pilot compositor

Issue: [#347](https://github.com/AiBrainCore/SistersFlowers/issues/347)

This increment adds a scene timeline and an approved-media compositor. It does not generate character art, synthesize a Vietnamese voice, or approve any asset.

## Timeline

`AnimTimeline` revisions belong to one episode. Each save locks the episode row and stores the next revision as a draft.

A revision records:

- exact duration from 30 to 45 seconds
- scenes whose shot durations must add up to the scene and to the episode
- camera framing: `wide`, `medium`, `close`, or `insert`
- stable asset ids for each shot
- crop mode and crop position
- transitions: `cut`, `fade`, or `dissolve`
- language-scoped dialogue, with Vietnamese required before compose
- timed English subtitles that fit two lines of at most 42 characters, placed with a 72 px side margin and a 180 px bottom margin

Approval is owner-only. Compose uses the approved revision only.

## Compose

`compose_timeline` assembles approved PNG, JPEG, WebP, or MP4 shot assets into a 1080×1920 H.264 MP4. English subtitles are burned into the safe area and also stored as a timed `mov_text` track.

Vietnamese audio is complete only when every Vietnamese dialogue cue is covered. Either each cue has its own approved voice chunk whose duration fits that cue and is audible, or one approved master track matches the episode duration and is audible across every dialogue window. A language tag of `vie` records the intended track. It does not prove the spoken language. Language remains an approval decision.

A `compose_timeline` job is created only when an approved manifest can be pinned. The manifest stores the timeline revision, script hash, asset ids, SHA-256 values, approval timestamps, and a SHA-256 of the scene, shot, dialogue, and subtitle content. A job without that manifest fails with `compose_manifest_required` and is not pinned later to a newer approval. The pinned snapshot is checked again before the render is stored and before the job is marked succeeded. A changed approval, revision, cue text, or file hash fails with `timeline_snapshot_changed`.

English subtitles must cover each Vietnamese dialogue interval, with a 150 ms tolerance at the edges. Partial overlap is rejected. Translation accuracy stays an editorial review.

The compose lock uses a fence token and a two-minute lease that is renewed during preflight and rendering. A stale holder cannot renew the lock after another worker has taken it.

Source objects are size-checked before they are read, one at a time, and the aggregate source size, temporary files, FFmpeg threads, per-command time, and total compose time are bounded. One timeline compose may run at a time across processes, using `AnimComposeLock`.

`fade` dips through black between shots and keeps the episode duration. `dissolve` cross-dissolves the previous picture into the next one with `xfade`, also keeping the episode duration. The first shot cannot dissolve, because there is no previous picture.

Subtitle order, overlap, readability, and coverage of Vietnamese dialogue are checked across the whole episode, including shot boundaries.

The local compose cost recorded on the job is internal accounting. `billedCostMicros` stays 0 because this path does not call a paid provider. A finished render is stored under a key derived from the job id, so a retry reuses that asset instead of creating another one.

The private Supabase adapter checks that the configured bucket is reported private before it reads or writes. Local disk remains the pilot default.

If the approved script, timeline, shot media, Vietnamese audio, dialogue, or English subtitles are missing or unapproved, the job fails with `missing_approved_media` and lists the gaps. It does not fall back to the solid-color mock render.

`compose_episode` remains the labelled mock pipeline check: solid background, generated tone, and static captions.

An approved logo, when supplied, is placed at 72×96 inside the title-safe area. The glowing shop sign is expected inside supplied frames. This compositor does not invent that artwork.

Rendered output stays unapproved until an owner reviews it. Generated mock output is not treated as an approved voice or picture.

## Pilot outline

Staff can create a draft outline for IVORY episode 1 with these beats: shop closes, quiet time, the envelope, denial, the knock, and the cliffhanger. The draft has no shot assets. Existing episode titles are left unchanged. The 20 English titles in the issue are draft working titles pending owner editorial approval, and they are not written over stored titles here.

Character continuity used by the pilot:

- Ivory: female elegant cactus
- Mochi: hungry cream and brown cat with an orange bow
- Rosie: rose diva
- Romeo: red heart balloon
- Oliver: olive tree with glasses and a vest
- The shop is alive only after people leave

## Providers and licensing

| Step | Choice | Status |
| --- | --- | --- |
| Picture assembly | Local FFmpeg, using media already stored and approved in the studio | Enabled for approved assets |
| Mock pipeline check | Local FFmpeg color, tone, and captions | Enabled and labelled |
| Video generation | External paid provider | Disabled until separate owner authorization, credentials, and a cost ceiling |
| Vietnamese speech | External TTS | Disabled until separate owner authorization, credentials, and a cost ceiling |
| Publishing | Existing disabled adapters | Disabled |

No third-party model weights, fonts beyond the host `Inter` face used for burned subtitles, or stock footage are bundled. Uploaded media must be material the studio is allowed to use. FFmpeg is used as the local encoder already required by the studio.

## Storage

`privateObjectStore()` selects the backend.

- `local` is the pilot default and writes under `ANIMATION_STUDIO_STORAGE_DIR` or `.data/animation-studio`.
- `supabase` writes to `ANIMATION_STUDIO_SUPABASE_BUCKET` with the service role. The bucket name cannot be `catalog`, and the bucket must be reported private. Reads use authenticated download. No public URL is issued. Live bucket policy and multi-instance access still need a configured private bucket before production use.

Unreleased media stays private and is served only through the staff asset route.

## Safety

Timeline compose uses the same job lease, cancellation token, budget reservation, and cost limits as other unpaid jobs. Paid generation and publishing stay disabled.
