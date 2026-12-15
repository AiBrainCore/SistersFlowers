# fal.ai API key storage

The owner enters the fal.ai key at `/admin/animation/settings/providers`. The application stores only AES-256-GCM ciphertext. The encryption key is separate from the database and must already exist on the server before a key can be saved.

Paid generation stays off when a key is saved, replaced, or removed.

## Server setup

1. On the server, generate a dedicated encryption key:

```bash
openssl rand -base64 48
```

2. Put that value in the server environment as `ANIMATION_SECRETS_KEY`. Use the same private environment file that already holds other server secrets. Do not commit it, paste it into GitHub, or send it in chat.

3. Restart the application so the process can read the new variable.

4. Sign in as the owner and open `/admin/animation/settings/providers`.

5. Enter the fal.ai API key in the password field and save it. The saved key is not shown again.

6. Use the connection check. It reads model pricing and does not generate video.

An API-scoped key can pass the pricing check and still be refused for balance or usage. Those reads need billing permission. The page reports that refusal without exposing the key.

## If the encryption key is missing

Saving is refused. The key is not written in plaintext, logged, or returned to the browser.

## Removal

Removing the stored key deletes the encrypted row. A server `FAL_KEY` value, if one was set separately, is not shown and is not deleted by this form.
