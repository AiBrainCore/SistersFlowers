# Finance Phase 1 — production acceptance

**Status: Phase 1 implemented and accepted for the next phase.** Checked on 26 December 2026.

## Production

- Production runs merge commit `a7c887f6` (PR #452).
- Migration `20261226145000_payment_qr_finance_protection` completed at 22:10 Vietnam time (UTC+7). Its triggers and restrictive foreign keys are active.
- DN-261226-001 is fully paid: 200,000 VND deposit and 800,000 VND balance. The extra 800,000 VND payment request is cancelled.
- The payment request for cancelled order DL-261225-003 is cancelled.
- No pending payment request remains for paid or cancelled orders.
- The migration changed only two obsolete pending payment requests. No order or payment record was changed during or after the migration at the time of this check.
- All eight orders created before the finance module and still in progress meet the default invoice register conditions. This was verified from production data and the register code, without opening an authenticated production admin session.
- Official e-invoice API issuing is disabled. No provider is configured and no invoices have been generated.

## QR scenarios

Local automated tests cover deposit and balance QR codes, full payment, cash balance, changing the payment method, expiration, cancellation, concurrent synchronization, and separation between sellers. The full local test suite passed: 301 tests. No production payments or test sales were created.

## Saved VietQR images

Closing a payment request in Sisters Flowers does not invalidate a VietQR image that the customer previously saved. The customer's banking app may still allow a transfer using that image. Reconciliation of duplicate and excess transfers will be part of a future bank API integration.

## Next phases

- Phase 2: integration with a selected e-invoice provider.
- Phase 3: bank API integration and payment reconciliation.
