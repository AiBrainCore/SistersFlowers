# Finance and e-invoice readiness — Phase 1

**Status: implemented.** See [production acceptance](finance-phase1-acceptance.md).

Phase 1 prepares the existing order system for Vietnamese electronic invoices. Official API issuing is disabled in code (`OFFICIAL_INVOICE_API_ENABLED`). No provider, tax rate, or historical invoice is seeded.

## Audit of the existing system

| Area | Existing state | Phase 1 change |
| --- | --- | --- |
| Orders | Web checkout, studio orders, and workshops share `Order`, `OrderItem`, and `Customer`. | Adds an independent billing snapshot to `Order`. |
| Sellers | Each new order freezes its legal seller in `sellerSnapshot`. | Invoices require and preserve that seller. Historical orders without a seller remain unresolved. |
| Payments | `OrderPayment`, `PaymentIntent`, and `PaymentAccount` record payments and receiving accounts. | Unchanged payment calculations. Accounting exports read these records separately from sales. |
| Commercial bill | Existing bill and PDF are order confirmations. | Vietnamese admin labels now call this an order confirmation. |
| Delivery | Status changes are recorded mostly in `OrderStatusHistory`; one legacy action did not write history. | A database trigger records every transition into or out of delivered/completed. |
| Refunds | An order could be marked `refunded`, without a separate refund amount. | Managers can record partial or full refunds as separate events. |
| E-invoices | Unused `SellerInvoiceConfig`; no invoice model or provider integration. | Extends that configuration and adds invoices, attempts, and tax rules. |
| Accounting | Existing payment reports. | Adds an invoice register and two CSV exports. |

## Data flow

```mermaid
flowchart LR
  A[Web checkout] --> O[Order]
  B[Studio order] --> O
  W[Workshop order] --> O
  O --> D[Delivery or pickup]
  O --> P[Payments and refunds]
  D --> E[Invoice readiness evaluation]
  E --> I[Invoice with frozen snapshots]
  I --> R[Invoice register]
  P --> X[Accounting CSV]
  R --> X
```

The order contact, flower recipient, payer, billing party, and legal seller remain distinct. Delivery addresses and contact names are copied into billing details only when the user presses the corresponding button.

## Database

Migration: `prisma/migrations/20261226141000_finance_einvoice_phase1/migration.sql`.

- `Order.billingDetails`: retail, individual, or business billing details and email preference. Retail still represents a sale.
- `Order.financeTracked`: false for orders existing before migration; true for new orders.
- `SellerInvoiceConfig`: separate tax regime, series, template, and references to server-side secrets for each seller.
- `Invoice`: frozen seller, buyer, line, and tax snapshots; official identifiers; documents; correction links.
- `InvoiceAttempt`: issuing and reconciliation attempts.
- `OrderFinanceEvent`: append-only handover, refusal, redelivery, and refund events.
- `SellerTaxRule`: confirmed, time-limited tax rules per seller.

All new tables have row-level security enabled and no public policies. Saved billing details for repeat orders are read from previous orders, so no separate billing-profile table is needed.

## Statuses

Existing order and payment statuses are unchanged. Shop pickup orders finish as `completed`; studio orders finish as `delivered`. Both are recognized.

- `not_issued`: no official invoice; issuing conditions are not met.
- `ready_to_issue`: goods were handed over and required order data exists.
- `processing`: an issuing request is in progress or its result is unknown.
- `issued`: official invoice confirmed.
- `failed`: the provider definitively rejected the request.
- `adjusted`: an adjustment was issued.
- `replaced`: a replacement was issued.

The first two statuses are derived from the order. Payment status does not determine invoice readiness.

## Security and permissions

- Owner: all finance data, seller settings, tax rules, and registration of invoices issued externally.
- Manager: finance data within the assigned city and seller; can edit billing details before issuing and record refunds.
- Accountant: read-only access to the invoice register, documents, and exports for sellers linked to the assigned city.
- Florist and viewer: no access to the finance register. A florist can enter billing details when creating a studio order and record delivery exceptions.

## Issuing and failure handling

`src/lib/invoices/provider.ts` defines the provider interface. `MockInvoiceProvider` is an in-memory adapter used by tests. Test documents are stored separately and are not shown as official invoices. Customer billing details sent to the test adapter are replaced with synthetic data.

An original invoice is unique per order and mode. After a timeout, reconciliation first queries the provider using the same idempotency key. Only a confirmed absence allows resending with that key.

Until a provider is connected, the owner can register an invoice already issued manually in the seller's portal and attach its PDF or XML.

## Taxes

No tax rates are preconfigured. Current prices remain unchanged. If an exclusive-tax rule would change the amount charged, automated issuing is blocked. Existing orders store final item prices; the invoice preserves those amounts.

## Open legal and business decisions

- Choose an e-invoice provider for each seller.
- Confirm the permitted retail invoice format for the selected invoice type.
- Confirm issuing time for goods, services, workshops, partner items, and mixed orders.
- Confirm each seller's tax regime and rates with the accountant.
- Confirm whether the Da Lat household business will use e-invoices.
- Update the privacy notice if required for collecting optional billing identification data.

## Phase 2

1. Select providers that support idempotent requests, lookup by the seller's request key, asynchronous status, PDF/XML retrieval, adjustments, replacements, and separate accounts for each seller.
2. Implement one adapter for the chosen provider and test it in that provider's sandbox.
3. Configure each seller separately and store credentials and certificates only on the server.
4. Add a background worker for pending and unknown requests, and a signed webhook endpoint if supported.
5. Implement invoice delivery to the buyer according to the saved email preference, with another way to retrieve the document.
6. Obtain approval for tax and timing rules, then enable official issuing separately for each seller.

## Saved VietQR images

Closing a payment request in Sisters Flowers does not invalidate a VietQR image that the customer previously saved. Duplicate and excess transfers will be reconciled through a future bank API integration.

## Later accounting work

The current system does not provide a full ledger, expense accounting, inventory valuation, or cost of goods. These can be added later using the accounting event interface.

## Follow-up protection

Migration `20261226145000_payment_qr_finance_protection`:

- Cancels pending payment requests when the order is paid, cancelled, refunded, or its payment plan changes.
- Rejects creation of a pending payment request that does not match the current order.
- Prevents physical deletion of orders with payments, refunds, handover records, or invoices. Such orders can be cancelled.
- Changes the payment and finance-event foreign keys to restrict deletion.

Orders created before the finance migration remain visible in the default register while they are still in progress. Only orders that were already completed or cancelled before that migration are hidden as historical orders.

Manual invoice registration requires the amount printed on the document and confirmation of the seller. A mismatched amount is recorded for review. The owner may explicitly register the document with its actual amount; the order amount remains unchanged and the invoice is marked for review.

Storefront reuse of saved billing details includes only details entered by that customer while signed in.

## Vietnamese invoice item names

Migration `20261227073600_order_item_vietnamese_name` adds the nullable `OrderItem.nameVi` column without rewriting existing orders or invoices. Previous application versions can continue to insert order items because the column is optional.

Website checkout, workshop registration, and staff-created orders save the Vietnamese name separately from the customer-facing `name`. Staff can enter a Vietnamese invoice name for a custom item. If it is omitted, staff entries that exactly match a product SKU use that product's Vietnamese name.

Older orders resolve missing Vietnamese names from catalog identifiers when an invoice is prepared. Unresolved items are marked for clarification, and an owner or manager can enter the Vietnamese name on the invoice page. Issued invoice snapshots remain unchanged. New replacement invoices use Vietnamese names, and adjustment lines use a Vietnamese description while retaining the original correction reason separately.

Apply the migration before deploying the application version that reads this column. Official invoice API issuing remains disabled.
