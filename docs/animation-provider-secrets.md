# fal.ai API key storage

The owner enters the fal.ai key at `/admin/animation/settings/providers`. The application stores only AES-256-GCM ciphertext. The encryption key is separate from the database and must already exist on the server before a key can be saved.

Saving or removing a key turns paid generation and publishing off in the same database transaction.

A connection check reads model pricing only. It does not authorize paid generation.

After a successful save, the admin page shows a clear Saved status. The saved key is never shown again.

## Server setup from a Mac with SSH

Cloud agents usually cannot reach the Superdata VPS on port 22. Prepare the encryption key from a Mac that already has SSH access:

```bash
bash scripts/mac-prepare-animation-secrets.sh
```

That script:

1. Checks the live `sisters-flowers` systemd user and `EnvironmentFile` settings.
2. Checks whether `ANIMATION_SECRETS_KEY` already exists in `/var/www/sisters-flowers/.env` or `/etc/sisters-flowers/animation-secrets.env` without printing the value.
3. Leaves an existing suitable key unchanged.
4. Creates a new key with `openssl rand -base64 48` only when none exists.
5. Sets file ownership for the real service user instead of blindly forcing root-only access when the service runs as another user.
6. Keeps a root-only backup under `/root/sisters-flowers-backups/animation-secrets.env`.
7. Forces paid generation, paid media, paid voice, paid lip-sync, and publishing off.
8. Restarts the service only when needed to load new configuration, then runs a health check.

Do not paste the encryption key into GitHub or chat. Do not enter the fal.ai API key through this script. The owner enters that key in admin after encryption is ready.

## Manual server steps

1. On the server, generate a dedicated encryption key only if none exists:

```bash
openssl rand -base64 48
```

2. If `ANIMATION_SECRETS_KEY` is already present and at least 32 characters, leave that value unchanged.

3. If it is absent, store the new value in `/var/www/sisters-flowers/.env` and in `/etc/sisters-flowers/animation-secrets.env`. Set ownership for the systemd service user and mode `600`. Do not commit the value, paste it into GitHub, or send it in chat.

4. Restart the application so the process can read the new variable.

5. Sign in as the owner and open `/admin/animation/settings/providers`.

6. Enter the fal.ai API key in the password field and save it. Confirm the Saved status. The saved key is not shown again.

7. Use the connection check. It reads model pricing and does not generate video.

An API-scoped key can pass the pricing check and still be refused for balance or usage. Those reads need billing permission. The page reports that refusal without exposing the key.

Automatic deploys run `git reset --hard`, which leaves the untracked `.env` file in place. The service reads that file again on restart and after a server reboot. Keep the root-only backup of `/etc/sisters-flowers/animation-secrets.env` with the server backups. Restoring the database without that encryption key leaves saved provider keys unreadable.

## If the encryption key is missing

Saving is refused. The form shows that server encryption is not ready. The key is not written in plaintext, logged, or returned to the browser.

## Removal

Removing the stored key clears the ciphertext and marks the credential revoked. After that removal, a server `FAL_KEY` value is not used. Saving a new key from the owner form makes the stored credential active again.
