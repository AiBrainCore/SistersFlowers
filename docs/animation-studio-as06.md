# Animation Studio AS-06 — Creative Studio

Issue: [#352](https://github.com/AiBrainCore/SistersFlowers/issues/352)

Creative Studio is the staff workspace for series canon, season planning, scripts, dialogue, storyboards, continuity review, and private import. It reuses series, season, episode, character, script version, timeline, asset, and approval records.

## Storage

`AnimCreativeRevision` stores one versioned JSON document for a bible, season plan, future-season ideas, episode script, storyboard, or continuity ledger. Each save inserts a new draft. Owner approval marks that version as canon and supersedes the previous approved version of the same target. Revert copies an older payload into a new draft and leaves history in place.

`AnimCreativeImport` records a package hash so the same applied package is not imported twice. Import writes drafts only. Episode titles, character names, approved scripts, voices, and media stay unchanged. Oliver is a deprecated olive-tree name. Imported drafts map Oliver character keys and speakers to Cookie. An existing Oliver row is reported for owner review and is not renamed by import.

Tables use row-level security and revoke access from `anon` and `authenticated` when those roles exist.

## Staff screens

Managers and owners with a valid city scope can open:

- `/admin/animation/series/[id]/studio`
- `/admin/animation/series/[id]/bible`
- `/admin/animation/series/[id]/characters`
- `/admin/animation/series/[id]/seasons`
- `/admin/animation/series/[id]/continuity`
- `/admin/animation/series/[id]/import`
- `/admin/animation/episodes/[id]/script`
- `/admin/animation/episodes/[id]/storyboard`

Approval, import apply, and import rollback are owner-only. Export is a staff-authenticated JSON download with private cache headers. Unpublished assets stay behind the existing private asset route.

## Canon rules

Unapproved ideas stay drafts. The IVORY seed still creates structure and character names only. Staff may prepare an S01E01 working draft with scene headings and empty dialogue. That draft is not canon until an owner approves it.

Continuity review is rules-based. It reports unknown characters, appearance differences, the deprecated Oliver name, shop-rule conflicts, missing English subtitles, incomplete cue timing, and unrevealed secrets that already appear in a script draft. Findings do not change approved canon. No paid model is called.

Cookie is the canonical olive-tree name. New seeds create Ivory, Rosie, Mochi, Romeo, and Cookie. Mochi is a female cat with a secret ninja personality. The series bible stores gender and a private real-life inspiration note for studio staff. Those notes are not seeded into this repository. Real team names stay in the private admin bible after staff enter them. An existing Oliver row is restored to Cookie only after preview and the confirmation `RENAME_OLIVER_TO_COOKIE`. The character id stays the same, so linked assets and script history remain attached.

A timeline draft can be created from an approved creative script. The timeline itself stays a draft until the existing timeline approval.

## Import package

```json
{
  "schemaVersion": 1,
  "seriesSlug": "synthetic-series",
  "bible": { "premise": "Synthetic premise" },
  "seasons": [{ "number": 1, "plan": { "storyDirection": "Synthetic arc" } }],
  "futureIdeas": { "ideas": [{ "seasonNumber": 2, "direction": "Synthetic idea" }] },
  "episodes": [{ "seasonNumber": 1, "episodeNumber": 1, "script": { "scenes": [] }, "storyboard": { "frames": [] } }],
  "continuity": { "facts": [] }
}
```

Dry-run preview reports conflicts before apply. Apply requires the confirmation text `APPLY_CREATIVE_IMPORT`. Confidential scripts and original character images belong in a private owner package, not in this repository.

Paid generation, publishing, and production deployment stay off for this increment.
