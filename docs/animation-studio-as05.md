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

`compose_timeline` assembles approved PNG, JPEG, WebP, or MP4 shot assets into a 1080×1920 H.264 MP4. The supplied approved audio file is mixed as the Vietnamese track. English subtitles are burned into the safe area and also stored as a timed `mov_text` track.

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
- `supabase` writes to `ANIMATION_STUDIO_SUPABASE_BUCKET` with the service role. The bucket name cannot be `catalog`. Reads use authenticated download. No public URL is issued.

Unreleased media stays private and is served only through the staff asset route.

## Safety

Timeline compose uses the same job lease, cancellation token, budget reservation, and cost limits as other unpaid jobs. Paid generation and publishing stay disabled.
