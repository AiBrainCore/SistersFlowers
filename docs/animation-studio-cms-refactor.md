# Animation Studio — CMS & publishing refactor

## Strategic split

| Environment | Role |
|---|---|
| ChatGPT + fal.ai MCP | Creative production (prompts, generation, editing) |
| Sisters Flowers Animation Studio | Series CMS, media library, import, preview, site publishing |

Do **not** rebuild a full AI video generator inside Sisters Flowers. Existing fal/pilot/compare/media tools remain under **Advanced / Developer**.

## Architecture assessment (preserved)

- Prisma `Anim*` catalog, private storage, provider secrets, pilot permits, media requests, character canon — **kept**.
- Additive migration only: `publishStatus`, episode media linkage, `AnimEpisodePart`, `AnimProductionPackageImport`.
- No destructive drops. No automatic paid generation. No automatic publishing.
- Role gates unchanged (`manager` use, `owner` approve/publish).
- Five locales for admin + storefront series copy.

## Primary admin navigation

Series · Episodes · Characters · Media Library · Publishing · Production Costs · Settings · **Advanced / Developer**

## fal incident (request `01a278fd-1d23-7780-b2b3-46abd7f27266`)

Root cause of lingering `provider_status_failed` after billing fallback: `falQueueAppId` truncated `fal-ai/wan/v2.2-a14b/image-to-video/turbo` to `fal-ai/wan`, so status/result URLs 404’d.

Canonical URLs now:

- Status: `https://queue.fal.run/fal-ai/wan/v2.2-a14b/image-to-video/turbo/requests/{id}/status`
- Result: `https://queue.fal.run/fal-ai/wan/v2.2-a14b/image-to-video/turbo/requests/{id}`

Pilot page includes **Reconcile without regenerating** for this request id. Does not submit a new paid job.

## Migration

`prisma/migrations/20261216100000_animation_publish_cms`

## Acceptance

A content manager can import a finished episode package, preview the master, and publish it without touching models, prompts, API keys, or rendering pipelines.

## Deploy

**Do not deploy to production without Albert’s approval.**
