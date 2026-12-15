# AS-12 multi-model pilot readiness

Publishing stays off. The first live trial is a single Wan 2.2 Turbo 480p shot (~$0.05) after the owner completes the gated steps below.

## Models

| Model | Input image field | Billing | Checked rate |
| --- | --- | --- | --- |
| Wan 2.2 Turbo | `image_url` | per clip | 480p $0.05, 580p $0.075, 720p $0.10 |
| Wan 3.0 image-to-video | `start_image_url` | per second | 480p $0.05, 720p $0.10, 1080p $0.20 |
| H3 Max Turbo | `image_url` | per second | 480p $0.025, 768p $0.04, 1080p $0.08 |
| H3 Max | `image_url` | per second | 480p $0.05, 768p $0.08, 1080p $0.16 |
| H3 Max Reference | `reference_image_urls` | per second plus reference tokens above 4096 | same output rates as H3 Max |
| Kling 2.5 Turbo Pro | `image_url` | unverified | stays inactive for paid use |
| Hailuo 2.3 standard | `image_url` | per clip | $0.28 for 6 seconds, $0.56 for 10 seconds |

The official H3 pages checked on 2026-12-15 do not match the earlier $0.015 and $0.03 per-second figures. The registry uses the official page rates.

Wan 2.2 Turbo has no duration field. A 5 second pilot length is a plan, and the returned clip length must be checked after a later authorized generation.

The live fal pricing API needs a server-side fal credential. The owner can store that key at `/admin/animation/settings/providers` after `ANIMATION_SECRETS_KEY` is set on the server. See `docs/animation-provider-secrets.md`. Without a key, prices come from the official model pages and the check date is stored on each model. A connection check reads pricing only and does not generate video.

## Pilot

Four planned trials, 5 seconds, 9:16:

- Wan 2.2 Turbo 480p: $0.05
- Wan 2.2 Turbo 720p: $0.10
- H3 Max Turbo 480p: $0.125
- H3 Max 480p: $0.25

Planned total: $0.525. Suggested cap: $1.00, stored as a draft and not activated.

The preview shows the prompt, the approved private Ivory reference when one exists, each model, resolution, and estimated cost. A shared character sheet cannot be used as the single-character media reference.

## First live Wan 480p shot

1. Confirm an individual Ivory reference is approved for media.
2. On the pilot page, prepare and approve the first Wan 480p permit while paid generation is still off.
3. From a Mac with SSH: `bash scripts/mac-enable-animation-paid-auth.sh`
4. On `/admin/animation/providers`, enable paid media for pilot.
5. On the pilot page, run the first Wan 480p shot, then fetch the result when ready.
6. Use Emergency stop to turn paid media off again.

`ANIMATION_PAID_MEDIA_AUTHORIZED=yes` alone does not submit a generation. The owner still enables the DB flags and clicks Run.

## Provider boundary

fal.ai is implemented behind a video provider adapter. Replicate, WaveSpeedAI, Kie AI, and RunningHub are listed and not connected.

Private reference delivery is time-limited and fetch-limited. A grant can be read up to three times while the provider ingests the image, then it is revoked. Finalize and failure still revoke remaining grants.

Billed cost uses `cost_total`. A nano amount without `cost_total` is not treated as a finalized bill. A charge above four times the estimate is recorded and left for manual review.

An ambiguous submit without a provider request id stays held. The reservation is released only when the provider request is found to be absent, including an owner-recorded absence.

## Production status checked on 2026-12-15

PR #361 was merged by AOGX-FF into `main` as `79ed0f3fdb425b0724181b1beb2f5e5a9a517029` at 2026-12-14 17:36 UTC, which is 2026-12-15 00:36 Asia/Saigon.

The production deploy workflow for that merge completed successfully. The public deploy health endpoint later reported the production checkout already at `79ed0f3fdb425b0724181b1beb2f5e5a9a517029`, with later automatic checks recording no-op deploys.

`https://sistersflowers.vn/admin/animation` responds and redirects to the admin login, so the animation admin route is present on the deployed app.

The public deploy log tail does not include the original build output, applied migration names, or private bucket state. Those remain unverified from outside the server. This check did not change production, run migrations there, or inspect private files.

Staging was not identified as a separate deployed environment for this repository.
