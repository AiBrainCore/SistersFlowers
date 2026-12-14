# Animation Studio safety follow-up

This follow-up closes the post-merge findings on PR #355. Paid generation stays off.

## Series and city access

Series records carry `cityScope` (`both` by default). Staff with one city may open series marked `both` or the same city. Production actions resolve the target request, take, or reference first, then check that record's series and the staff city. A form `seriesId` that does not match the target is rejected. Episodes, characters, assets, and references must belong to that series.

## Voice approval

Mock takes store silent audio with `audioKind` `mock_silent`. Language review can mark the line reviewed, but the take stays `language_reviewed` and `productionApproved` stays false. Production approval requires a non-mock audible take and an earlier language review. Timeline readiness rejects mock or silent voice assets.

## Reference approval

Approving a character reference changes only that reference row. It does not mark the whole asset approved for shots. A shared multi-character board cannot be approved for media use. One approved reference is kept per series, character, and view, using a row lock and a partial unique index.

## Paid media lifecycle

Activation validates the pinned reference hash, model pricing, and approval state. While paid media is disabled, activation stops before any provider call. The stored lifecycle can queue, reserve budget, submit once, persist the provider request id, correlate an authenticated webhook, download privately, and record billed cost. Private asset ids are not turned into public URLs. Models without verified pricing cannot activate.

Mock video output is a still simulation and does not qualify as generated video.
