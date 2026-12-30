# Sisters Flowers

Vietnamese flower storefront and studio operations for Đà Nẵng (SF-DANANG) and Đà Lạt (SF-DALAT). Five locales: VI, EN, RU, KO, ZH. The two stores retain their separate business entities.

## Local development

```bash
npm ci
npm run dev
```

Open http://localhost:3000. Use local environment configuration; never copy production credentials into the repository. See `.env.example` for variable names.

## Production: SUPER DATA VPS

The production Next.js application runs on the **SUPER DATA VPS**, behind nginx, at https://sistersflowers.vn. It is not hosted on Hostinger.

- App directory: `/var/www/sisters-flowers`
- Runtime secrets: `/var/www/sisters-flowers/.env` (server-only, permissions 600; never commit or paste into chat)
- Service: `sisters-flowers.service` (systemd)
- Deployment: GitHub main, `scripts/deploy-production.sh`, VPS autodeploy; merging to main can deploy production.
- `NEXT_PUBLIC_SITE_URL=https://sistersflowers.vn` in the server environment.

See [infrastructure and deployment](docs/knowledge-transfer/09_INFRASTRUCTURE_AND_DEPLOYMENT.md) and [Ivory Messenger runbook](docs/ivory-messenger-danang.md). Do not restart or deploy production without authorization.
