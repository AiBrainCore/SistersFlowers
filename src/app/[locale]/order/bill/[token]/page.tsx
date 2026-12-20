import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { formatVnd } from "@/data/products";
import { LEGAL_SELLER } from "@/lib/legal-seller";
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
    <main className="mx-auto max-w-lg px-5 py-12">
      <div className="rounded-2xl bg-[#C24712] px-5 py-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/email-wordmark-white.png"
          alt="Sisters Flowers"
          className="mx-auto h-auto w-48"
        />
      </div>
      <h1 className="serif mt-6 text-3xl text-forest">{copy.title}</h1>
      <p className="mt-2 text-sm text-citrus">{bill.code}</p>
      <p className="mt-2 text-sm text-moss">{copy.notVat}</p>
      <p className="mt-4 text-sm leading-6 text-forest">
        <strong>{LEGAL_SELLER.legalNameVi}</strong>
        <br />
        {copy.taxCode}: {LEGAL_SELLER.taxCode}
        <br />
        {LEGAL_SELLER.addressVi}
        <br />
        {copy.branch}: {bill.branchName} · {bill.branchAddress}
        <br />
        {copy.customer}: {bill.customerName} · {bill.phone}
        <br />
        {bill.address}
      </p>
      <ul className="mt-6 grid gap-2 text-sm text-forest">
        {bill.lines.map((line) => (
          <li key={`${line.name}-${line.qty}`} className="flex justify-between gap-3">
            <span>
              {line.qty}× {line.name}
            </span>
            <span>{formatVnd(line.lineTotal, bill.locale)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-forest">
        {copy.delivery}: {formatVnd(bill.deliveryFee, bill.locale)}
        <br />
        <strong>
          {copy.total}: {formatVnd(bill.total, bill.locale)}
        </strong>
      </p>
      <a
        className="mt-6 inline-flex min-h-11 items-center rounded-full bg-citrus px-5 text-sm font-medium text-white"
        href={`/api/order/bill/${token}`}
      >
        PDF
      </a>
    </main>
  );
}
