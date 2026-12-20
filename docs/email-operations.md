# Email operations

## Recipients

| Event | From | To |
| --- | --- | --- |
| New online or manual order, payment, cancel, refund | `orders@` | `orders@` |
| Customer order, payment, pickup ready, delivered, cancelled | `orders@` | customer email only |
| Inquiry | `info@` | `info@` and the customer |
| Auth | `info@` | customer |
| B2B | `info@` | consented contact |

Manual orders do not require a customer email. Missing customer email never falls back to an internal mailbox.

Internal mail is Vietnamese. Ordinary workflow steps (`making`, `ready`, `delivered`) do not email the studio.

## Production rollout (needs approval)

1. Confirm VPS has `SMTP_USER_ORDERS`, `SMTP_PASSWORD_ORDERS`, `MAIL_FROM_ORDERS=orders@`, `MAIL_ORDERS_INBOX=orders@`.
2. Deploy only after approval. Code routes order alerts to `orders@` even if `MAIL_STUDIO_INBOX` is still `info@`.
3. In the P.A Vietnam mailbox admin for `orders@`, add filters:
   - subject contains `[ĐÀ LẠT]` → folder `Đà Lạt`, leave unread
   - subject contains `[ĐÀ NẴNG]` → folder `Đà Nẵng`, leave unread
4. Do not delete mail automatically.

Mailbox admin access was not available in this change. Filters are not applied until that access and approval exist.

## Accidental unsubscribe

Production row: `info@sistersflowers.vn`, source `unsubscribe_link`, created 2026-12-20 14:03 Asia/Saigon.

Suppression is global, not category-specific. Order alerts are transactional and are not skipped by this row. Welcome/marketing mail to `info@` would be skipped. B2B uses the same table.

Do not delete the row without approval. Recovery, if approved: delete only `EmailSuppression` where email is `info@sistersflowers.vn`.

Opening an unsubscribe link no longer unsubscribes. The visitor must confirm.