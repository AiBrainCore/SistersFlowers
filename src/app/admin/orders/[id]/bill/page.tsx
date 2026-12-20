import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { sendOrderBillEmailAction } from "@/app/admin/payments/actions";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { formatVnd } from "@/data/products";
import { LEGAL_SELLER } from "@/lib/legal-seller";
import { billCopy } from "@/lib/payments/order-bill-copy";
import { loadOrderBillForStaff } from "@/lib/payments/order-bill-access";
import { mailPublicSiteUrl } from "@/lib/mail/config";

export default async function AdminOrderBillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const staff = await requireStaff({ minRole: "florist" });
  const { id } = await params;
  const { sent, error } = await searchParams;
  const { t } = await getAdminT();
  const bill = await loadOrderBillForStaff(id, staff.cityScope);
  if (!bill) notFound();
  const copy = billCopy[bill.locale];
  const publicUrl = bill.trackingToken
    ? mailPublicSiteUrl(`/${bill.locale}/order/bill/${bill.trackingToken}`)
    : "";
  const share = copy.shareText(
    bill.code,
    formatVnd(bill.total, bill.locale),
    publicUrl,
  );
  const phoneDigits = bill.phone.replace(/\D/g, "");
  const whatsapp = `https://wa.me/${phoneDigits.startsWith("84") ? phoneDigits : phoneDigits.replace(/^0/, "84")}?text=${encodeURIComponent(share)}`;
  const zalo = publicUrl
    ? `https://zalo.me/share?url=${encodeURIComponent(publicUrl)}`
    : "";

  return (
    <AdminShell title={t.orders.billTitle} section="orders">
      <p className="admin-order-bill-nav">
        <Link href={`/admin/orders/${bill.orderId}`}>← {t.orders.open}</Link>
      </p>
      {sent ? <p className="admin-banner-ok">{t.orders.billSent}</p> : null}
      {error === "email" ? (
        <p className="admin-banner-err">{t.orders.billNoEmail}</p>
      ) : null}
      <article className="admin-card admin-order-bill">
        <header className="admin-order-bill-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/email-wordmark-white.png" alt="Sisters Flowers" />
        </header>
        <h1>{copy.title}</h1>
        <p className="admin-order-bill-code">{bill.code}</p>
        <p className="admin-order-bill-note">{copy.notVat}</p>
        <p>
          <strong>{LEGAL_SELLER.legalNameVi}</strong>
          <br />
          {copy.taxCode}: {LEGAL_SELLER.taxCode}
          <br />
          {LEGAL_SELLER.addressVi}
          <br />
          {copy.branch}: {bill.branchName} · {bill.branchAddress}
        </p>
        <p>
          {bill.customerName} · {bill.phone}
          <br />
          {bill.address}
        </p>
        <ul className="admin-order-bill-lines">
          {bill.lines.map((line) => (
            <li key={`${line.name}-${line.qty}`}>
              <span>
                {line.qty}× {line.name}
              </span>
              <strong>{formatVnd(line.lineTotal, bill.locale)}</strong>
            </li>
          ))}
        </ul>
        <p>
          {copy.delivery}: {formatVnd(bill.deliveryFee, bill.locale)}
          <br />
          <strong>
            {copy.total}: {formatVnd(bill.total, bill.locale)}
          </strong>
        </p>
      </article>
      <div className="admin-order-bill-actions">
        <a className="admin-btn admin-btn-sm" href={`/api/admin/orders/${bill.orderId}/bill`}>
          {t.orders.downloadPdf}
        </a>
        {bill.email ? (
          <form action={sendOrderBillEmailAction}>
            <input type="hidden" name="orderId" value={bill.orderId} />
            <button type="submit" className="admin-btn admin-btn-sm">
              {t.orders.sendBillEmail}
            </button>
          </form>
        ) : (
          <span className="admin-order-detail-muted">{t.orders.billNoEmail}</span>
        )}
        <a className="admin-btn admin-btn-sm" href={whatsapp} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        {zalo ? (
          <a className="admin-btn admin-btn-sm" href={zalo} target="_blank" rel="noreferrer">
            Zalo
          </a>
        ) : null}
      </div>
    </AdminShell>
  );
}
