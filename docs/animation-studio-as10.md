# AS-10 episode production orchestrator

This is the design for the later episode line. It is not enabled, and it does not call paid providers.

## Goal

An owner selects an episode in administration. The studio then prepares the script draft, shot plan, generation requests, voice takes, subtitles, and a compose job. Each step stays reviewable. Nothing publishes itself.

## Sequence

1. Require an approved script revision and an owner-selected reference for every cast character in the shot.
2. Create shot media drafts only from assets approved for media use.
3. Keep mock output labeled as simulation until a real provider result is stored.
4. Create voice takes per dialogue line, pinned to the character voice version.
5. Require language review, then production approval of audible audio, before a take can enter composition.
6. Assemble the episode only from the approved timeline manifest.
7. Show cost, failures, and retries before any publish decision.

## Gates

- Private image import stays outside Git. Files are inventoried by hash, stored privately, and remain candidates until the owner selects one design per character.
- Candidate boards are not interchangeable approved references.
- Paid media, voice, lip sync, and publishing stay off until a separate owner authorization.
- A failed or ambiguous provider submission is reconciled. It is not submitted again under the same identity.
- City scope and series membership are checked on the server for every step.

## Not in this design

AS-10 does not import the private pack, approve candidate art, or start the first real IVORY episode. Those remain owner gates after this safety work.
