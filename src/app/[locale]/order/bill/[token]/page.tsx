import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { OrderBillDocument } from "@/components/order-bill-document";
import styles from "@/components/order-bill-document.module.css";
import { billCopy } from "@/lib/payments/order-bill-copy";
import { loadOrderBillByToken } from "@/lib/payments/order-bill";

export default async function PublicOrderBillPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  if (!isLocale(locale) || !token) notFound();
  const bill = await loadOrderBillByToken(token);
  if (!bill) notFound();
  const copy = billCopy[bill.locale];

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 pb-16">
      <OrderBillDocument bill={bill} />
      <a className={styles.download} href={`/api/order/bill/${token}`}>
        {copy.download}
      </a>
    </main>
  );
}
