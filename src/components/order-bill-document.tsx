import { formatVnd } from "@/data/products";
import { LEGAL_SELLER } from "@/lib/legal-seller";
import { billCopy } from "@/lib/payments/order-bill-copy";
import {
  billDisplayDate,
  billPlaceText,
  usableBillValue,
  type OrderBill,
} from "@/lib/payments/order-bill";
import { qualifiesForFreeDelivery } from "@/lib/free-delivery";
import styles from "./order-bill-document.module.css";

export function OrderBillDocument({ bill }: { bill: OrderBill }) {
  const copy = billCopy[bill.locale];
  const phone = usableBillValue(bill.phone);
  const pickup = bill.fulfillment === "pickup";
  const when = [billDisplayDate(bill.deliveryDate), bill.deliveryTime]
    .filter(Boolean)
    .join(" · ");
  const pay =
    bill.paymentStatus === "paid"
      ? copy.paid
      : bill.paymentStatus === "deposit"
        ? `${copy.deposit}: ${formatVnd(bill.depositAmount, bill.locale)} · ${copy.remain}: ${formatVnd(bill.remain, bill.locale)}`
        : copy.payment;

  return (
    <article className={styles.sheet}>
      <header className={styles.head}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/email-wordmark-white.png" alt="Sisters Flowers" />
      </header>
      <div className={styles.titleRow}>
        <div>
          <h1>{copy.title}</h1>
          <p className={styles.note}>{copy.notVat}</p>
        </div>
        <strong className={styles.code}>{bill.code}</strong>
      </div>

      <div className={styles.parties}>
        <section>
          <h2>{copy.seller}</h2>
          <p>
            <strong>{LEGAL_SELLER.legalNameVi}</strong>
          </p>
          <p>
            {copy.taxCode}: {LEGAL_SELLER.taxCode}
          </p>
          <p>{billPlaceText(LEGAL_SELLER.addressVi)}</p>
          <p>
            {LEGAL_SELLER.phoneDisplay} · {LEGAL_SELLER.email}
          </p>
        </section>
        <section>
          <h2>{copy.customer}</h2>
          <p>
            <strong>{bill.customerName}</strong>
          </p>
          {phone ? (
            <p>
              {copy.phone}: {phone}
            </p>
          ) : null}
          <p>
            {pickup ? copy.pickup : copy.address}: {billPlaceText(bill.address)}
          </p>
          <p>
            {copy.branch}: {bill.branchName}
          </p>
          {when ? (
            <p>
              {copy.when}: {when}
            </p>
          ) : null}
        </section>
      </div>

      <table className={styles.table}>
        <thead>
          <tr>
            <th>{copy.item}</th>
            <th>{copy.qty}</th>
            <th>{copy.amount}</th>
          </tr>
        </thead>
        <tbody>
          {bill.lines.map((line) => (
            <tr key={`${line.name}-${line.qty}-${line.unitPrice}`}>
              <td>{line.name}</td>
              <td>{line.qty}</td>
              <td>{formatVnd(line.lineTotal, bill.locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className={styles.totals}>
        <div>
          <dt>{copy.subtotal}</dt>
          <dd>{formatVnd(bill.subtotal, bill.locale)}</dd>
        </div>
        <div>
          <dt>{copy.delivery}</dt>
          <dd>{formatVnd(bill.deliveryFee, bill.locale)}</dd>
        </div>
        {qualifiesForFreeDelivery({
          citySlug: bill.citySlug,
          subtotal: bill.subtotal,
          km: bill.deliveryKm,
          fulfillment: bill.fulfillment,
        }) && bill.deliveryFee === 0 ? (
          <p className={styles.pay}>{copy.freeDeliveryNote}</p>
        ) : null}
        <div className={styles.grand}>
          <dt>{copy.total}</dt>
          <dd>{formatVnd(bill.total, bill.locale)}</dd>
        </div>
      </dl>
      <p className={styles.pay}>{pay}</p>
    </article>
  );
}
