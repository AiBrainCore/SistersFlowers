# Animation Studio 2.0 — audit (2026-12-15)

**Principle:** Create externally → Import → Store → Organize → Approve → Publish → Distribute → Analyze.

**Not:** rebuild fal.ai / Runway inside Sisters Flowers.

Base tip audited: `main` after #380 (`bbc097f`).

## KEEP

- Prisma `Anim*` domain (series → season → episode → parts → assets → approvals)
- Additive CMS fields from #380: `publishStatus`, cover/poster/master/subtitle ids, `AnimEpisodePart`, `AnimProductionPackageImport`
- Site publishing (`series-publishing.ts`) — manual owner approval only
- Public `/{locale}/series/[slug]` + `/api/series/media/[id]` (published only)
- Private storage + staff asset API + fal reconcile (no regenerate)
- Ivory cast / canon / private image import / provider secrets / RBAC
- Creative bible revisions (`AnimCreativeRevision` scope `bible`) as Production Bible store
- Social `requestPublish` stub (always refuses — keep until real adapters)

## REFACTOR

- Unify primary nav on **StudioCmsNav** (Dashboard / Series / Characters / Media / Bible / Publishing / Analytics / Settings)
- Series hub: CMS-first episode list; demote produce/storyboard/generator tabs
- Episode page: large player + download + approve/publish; timeline/AI tools under Advanced
- Settings: separate site publishing from “social connections”
- Media Library: evolve toward DAM over `AnimAsset` (Phase B)

## HIDE (Advanced / Developer — keep code)

- `/pilot`, `/compare`, `/media`, `/continuity`, `/import` (creative JSON), `/studio`
- `/jobs`, `/providers`, `/settings/providers`
- Episode `/produce`, `/production`, `/storyboard` as daily path
- Budget page remains reachable as Analytics & Costs entry (Phase E expands)

## ADD (roadmap)

| Item | Phase |
|---|---|
| CMS Dashboard metrics | A (this PR) |
| Episode Versions (`AnimEpisodeVersion`) | B |
| DAM tags / rights / relations | B |
| Download packages (episode ZIP) | B |
| IVORY S01E01 **V8** import from fal URLs | B |
| Character costumes as first-class variants | B/C |
| Global CMS search | B |
| Public `/characters/*` + richer `/series` index | C |
| Content relations (article/product) | C |
| Publishing Center + manual social export | D |
| Official social API adapters | D |
| Analytics & cost reporting | E |

## DEPRECATE (stop featuring)

- In-app paid generation as the primary workflow
- Pilot wizards in series primary UI
- Auto-publish / social post without owner action
- Hardcoding 40s as the only episode length (CMS already allows 5–600s)

## PR plan

1. **Phase A** — Audit, Dashboard, CMS nav, episode CMS shell (this PR) — no merge/deploy without Albert
2. **Phase B** — Media import/download + V8 Final Master into permanent storage
3. **Phase C** — Public catalog polish + SEO + relations
4. **Phase D** — Publishing Center + manual social export → API adapters
5. **Phase E** — Analytics / IP metadata

## Constraints (owner)

- No destructive migrations
- No paid AI generation
- No social publishing
- No merge to `main` / no production deploy without Albert’s approval
