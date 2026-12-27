import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { OrderEditForm } from "@/components/admin/order-edit-form";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import { orderMatchesCityScope } from "@/lib/staff-roles";

export const dynamic = "force-dynamic";

export default async function AdminOrderEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  // Full buyer/receiver/address edit — manager+ so florists don't change by mistake.
  const staff = await requireStaff({ minRole: "manager" });
  const { id } = await params;
  const { error: errorRaw } = await searchParams;
  const error =
    errorRaw === "1" || errorRaw === "quote_required" ? errorRaw : undefined;
  const { locale, t } = await getAdminT();

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: { orderBy: { id: "asc" } },
      branch: { include: { city: true } },
    },
  });
  if (!order) notFound();
  if (!orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }

  return (
    <AdminShell title={`${t.common.edit} · ${order.saleCode || order.reference}`} section="orders" hideCityBar>
      <p style={{ marginBottom: 16 }}>
        <Link href={`/admin/orders/${order.id}`}>← {t.common.backToList}</Link>
        {" · "}
        <Link href="/admin/orders">{t.orders.title}</Link>
      </p>
      <p className="admin-banner-err" style={{ marginBottom: 16 }}>
        {t.orders.editWarning}
      </p>
      <OrderEditForm
        locale={locale}
        t={t}
        error={error}
        order={{
          id: order.id,
          source: order.source,
          reference: order.reference,
          saleCode: order.saleCode,
          customerName: order.customerName,
          phone: order.phone,
          email: order.email,
          address: order.address,
          zone: order.zone,
          deliveryDate: order.deliveryDate,
          deliveryTime: order.deliveryTime,
          productionDate: order.productionDate,
          fulfillment: order.fulfillment,
          recipientName: order.recipientName,
          recipientPhone: order.recipientPhone,
          notes: order.notes,
          cardMessage: order.cardMessage,
          hotelName: order.hotelName,
          roomNumber: order.roomNumber,
          anonymousSender: order.anonymousSender,
          paymentStatus: order.paymentStatus,
          depositAmount: order.depositAmount,
          deliveryFee: order.deliveryFee,
          deliveryDistanceMeters: order.deliveryDistanceMeters,
          citySlug: order.branch?.city.slug || "",
          items: order.items.map((item) => ({
            id: item.id,
            name: item.name,
            qty: item.qty,
            price: item.price,
          })),
        }}
      />
    </AdminShell>
  );
}
