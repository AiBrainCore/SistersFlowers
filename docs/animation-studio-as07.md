# Animation Studio AS-07 to AS-09

Issue: [#354](https://github.com/AiBrainCore/SistersFlowers/issues/354)

This increment adds media generation, character voice production, and a private reference library on top of the existing Animation Studio jobs, budget windows, and private assets.

## Private handoff

Creative Studio import accepts schema version 1. An `ivory-handoff-v2` manifest is mapped onto that schema before preview. The mapping keeps character names, episode titles, approved scripts, and existing character rows unchanged. Oliver aliases become Cookie in new drafts. Candidate boards stay unapproved. Proposed relationships are reported and are not written as approved canon. Private inspiration text stays in the private admin draft if an owner later applies the import. Public fixtures use synthetic notes only.

## AS-07 Media generation

Staff can create a shot-level image or image-to-video draft with a model, prompt, reference asset, duration, aspect ratio, and resolution. The capability registry records different reference controls for Wan, Hailuo, and Kling. Estimates use integer USD micro-units. A shot estimate above the shot limit is rejected. Generation requires owner approval. Mock approval runs the mock adapter, stores an unapproved private frame, reserves budget, and records internal cost. Paid requests stay `approved_pending_activation`. The fal.ai adapter builds the documented request body and refuses network calls unless paid generation, the media flag, `ANIMATION_PAID_MEDIA_AUTHORIZED=yes`, and `FAL_KEY` are all present. Those flags stay false in this release. Failed mock generations can be retried up to the request limit. Cancellation uses the existing job cancel path and releases a held reservation.

## AS-08 Voices

Each series character can receive a stable voice profile. Known cast keys use three female and two male profiles. A new direction creates a new profile version. Production takes pin that version, require a speaker, emotion, Vietnamese line, English subtitle, and cue timing, and store a mock WAV as an unapproved private asset. Language approval is owner-only. Lip sync uses a mock provider. Paid voice and lip-sync flags stay false. Voice cloning is rejected unless a later consent record exists, and cloning stays off on new profiles. Dialogue preview remains the existing read-aloud path and is not stored as a production take.

## AS-09 Visual continuity

References are registered as candidates. Original and candidate origins stay visible for owner selection. Approval is owner-only and supersedes the previous approved reference of the same character and view. A multi-character board without a character key cannot be approved as a character design. Shot cast assignments record costume, expression, and pose. Continuity checks report missing approved references, unapproved assignments, character mismatches, and the deprecated Oliver name. Visual review records acceptance or rejection with retry history. Automated scoring is not used as a substitute for this review.

Paid generation, publishing, and production deployment stay off.
