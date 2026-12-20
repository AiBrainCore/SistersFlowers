import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { sendOrderBillEmailAction } from "@/app/admin/payments/actions";
import { OrderBillDocument } from "@/components/order-bill-document";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { formatVnd } from "@/data/products";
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
  const whatsapp = phoneDigits
    ? `https://wa.me/${phoneDigits.startsWith("84") ? phoneDigits : phoneDigits.replace(/^0/, "84")}?text=${encodeURIComponent(share)}`
    : `https://wa.me/?text=${encodeURIComponent(share)}`;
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
      <OrderBillDocument bill={bill} />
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
        ) : null}
        <a className="admin-btn admin-btn-sm" href={whatsapp} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        {zalo ? (
          <a className="admin-btn admin-btn-sm" href={zalo} target="_blank" rel="noreferrer">
            Zalo
          </a>
        ) : null}
        {bill.email ? null : (
          <span className="admin-order-detail-muted">{t.orders.billNoEmail}</span>
        )}
      </div>
    </AdminShell>
  );
}
