# 25 — Changelog and Handover Protocol

## 2026-12-13 image alt

See `docs/knowledge-transfer/updates/2026-12-13-image-alt.md`. Not deployed.

## This baseline

- Date: 2026-12-12
- Module: knowledge transfer
- Purpose: establish ChatGPT project context
- Files: `docs/knowledge-transfer/*`
- Commit/PR: created by the audit branch; see the pull request that adds this directory
- Deployment: documentation only; not required for production behavior
- Production verification: site SHA matched main before docs were added

## Protocol after future development

For every significant change, append an entry here or in a dated file under `docs/knowledge-transfer/updates/` with:

- Date
- Module
- Business purpose
- Files changed
- Commit and PR
- Architecture decisions
- Tests
- Deployment status
- Production verification
- New risks
- Remaining work
- Roadmap changes

## Incremental transfer to ChatGPT

1. Do not repeat the full audit for ordinary changes.
2. Upload only the new update note plus any changed register rows.
3. If a decision changes an invariant, also update `23_CHATGPT_MASTER_CONTEXT.md` and the relevant domain file.
4. If pricing, payments, legal identity, or deploy architecture changes, refresh files 03, 07, 08, or 09.
5. Keep secrets and customer data out of updates.
6. Mark deployment separately from merge. A merged PR is not live until the VPS SHA matches and the affected page is checked.

## Suggested update template

```
Date:
Module:
Business purpose:
Files:
Commit / PR:
Decision:
Tests:
Merged:
Deployed SHA:
Production check:
Risks:
Remaining:
Roadmap:
```

## When to repeat a full audit

- Database provider or host change
- Legal entity change
- Payment rail activation
- Pricing model change
- Major incident
- More than a quarter of modules changed since this baseline

CI automation for this protocol is intentionally not implemented.
