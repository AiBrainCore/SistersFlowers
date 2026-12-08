# Secrets (do not commit real values)

Put private hosting / SSH / panel / database credentials only in files under this folder.
Everything here is gitignored except this README.

Never paste passwords into chat, pull requests, or committed files.

## Recommended local files (gitignored)

| File | Purpose |
| --- | --- |
| `secrets/server.env` | VPS / domain panel / deploy |
| `secrets/supabase.env` | Supabase URL, keys, DB password |
| `secrets/mail.env` | P.A Vietnam / maychuemail SMTP passwords (never commit). Template: `secrets/mail.env.example` — copy to `mail.env` and fill the password only. Quote values with `$` / `!`. |
| `secrets/openai.env` | `OPENAI_API_KEY` for catalog vision/copy enrichment. Template: `secrets/openai.env.example` |
| `secrets/vapid.env` | Web Push VAPID keys for staff order alerts (phone + PC). Template: `secrets/vapid.env.example`. From Mac (no manual VPS edit): `bash scripts/mac-apply-vapid-env.sh` — generates keys if missing, copies to VPS `.env`, restarts the app. |
| `.env.local` (repo root) | Local Next.js overrides |

## Supabase

1. Keep URL + publishable key + DB password in `secrets/supabase.env`
2. Local app/Prisma use `.env` / `.env.local` with `DATABASE_URL` + `DIRECT_URL`
3. Production VPS must set the same two vars in the systemd/service env (never git)
4. Catalog import needs the **Secret** API key (`sb_secret_...`) in  
   `secrets/supabase-service.env` (gitignored).  
   Template: `secrets/supabase-service.env.example`  
   Supabase → Project Settings → API → **Secret keys** → default  
   Never commit; used only by `npm run catalog:import-buckets`.

See `docs/supabase-migration.md` and `docs/catalog-import.md`.
