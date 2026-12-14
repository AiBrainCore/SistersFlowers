# Animation studio completion stage

This stage works from the merged AS-10A, AS-10B, and AS-10C code. Paid generation stays off. Nothing here deploys or publishes.

## Private image import

Import validates PNG size, decoded dimensions, and pixel count before writing. Records are created in one transaction under a package lock. A retry of the same package returns the existing import. An interrupted import leaves no partial item set.

## Episode production

Each storyboard frame uses the approved reference of its own character. A missing or mismatched reference stops the run. Production writes are fenced by a lease token. Script and storyboard revisions stay pinned to the run. Subtitles keep the shot index of the spoken line. Mock images are not treated as production video.

## fal.ai result path

The result adapter reads queue status and result URLs from the owner and app path, then reads the billed amount from billing events. Official webhook signatures use the fal ED25519 headers and JWKS. Private delivery grants last long enough for a queued fetch and still expire. Paid calls remain disabled.

## Visual canon and first episode

The owner-selected sheet is recorded as IVORY Character Visual Canon v1.0. Separate character references, both Mochi costumes, the historical Ivory design, and a scale comparison stay private candidates until the owner reviews them.

S01E01 The Black Envelope is saved as a working draft with Vietnamese dialogue and English subtitles. It is not marked approved.

The reusable animation library stores fragment metadata and supports search and reuse. It does not start paid generation.

The first Ivory shot plan uses a 5 second economical estimate at 480p or 720p. The plan does not submit a paid request.

## Studio home

The studio home lists series as cards and links to budget, publishing, and advanced settings. New series creation asks for one source language, suggests the other four, and saves only after the editor confirms the translations. Known series phrases are filled locally. Other text stays available for review. Paid translation stays off.

Budget shows spend, reserved amounts, remaining limits, and the projected first-shot cost. Jobs, mock compose, and the studio switch live under advanced settings. Create next episode walks from the script through owner review without approving anything.
