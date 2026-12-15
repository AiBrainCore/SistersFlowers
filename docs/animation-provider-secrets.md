# fal.ai API key storage

The owner enters the fal.ai key at `/admin/animation/settings/providers`. The application stores only AES-256-GCM ciphertext. The encryption key is separate from the database and must already exist on the server before a key can be saved.

Saving or removing a key turns paid generation and publishing off in the same database transaction.

A connection check reads model pricing only. It does not authorize paid generation.

## Server setup

1. On the server, generate a dedicated encryption key:

```bash
openssl rand -base64 48
```

2. If `ANIMATION_SECRETS_KEY` is already present, leave that value unchanged.

3. If it is absent, store the new value in `/var/www/sisters-flowers/.env` and in `/etc/sisters-flowers/animation-secrets.env`. Keep both files readable only by root. Do not commit the value, paste it into GitHub, or send it in chat.

4. Restart the application so the process can read the new variable.

5. Sign in as the owner and open `/admin/animation/settings/providers`.

6. Enter the fal.ai API key in the password field and save it. The saved key is not shown again.

7. Use the connection check. It reads model pricing and does not generate video.

An API-scoped key can pass the pricing check and still be refused for balance or usage. Those reads need billing permission. The page reports that refusal without exposing the key.

Automatic deploys run `git reset --hard`, which leaves the untracked `.env` file in place. The service reads that file again on restart and after a server reboot. Keep a root-only backup of `/etc/sisters-flowers/animation-secrets.env` with the server backups. Restoring the database without that encryption key leaves saved provider keys unreadable.

## If the encryption key is missing

Saving is refused. The key is not written in plaintext, logged, or returned to the browser.

## Removal

Removing the stored key clears the ciphertext and marks the credential revoked. After that removal, a server `FAL_KEY` value is not used. Saving a new key from the owner form makes the stored credential active again.
