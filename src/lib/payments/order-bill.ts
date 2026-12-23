import { LEGAL_SELLER } from "@/lib/legal-seller";
import { parseSellerSnapshot, sellerDisplayName } from "@/lib/sellers";
import { prisma } from "@/lib/db";
import { isLocale, type Locale } from "@/i18n/config";
import { remainAmount } from "@/lib/studio-orders";

export type OrderBillLine = {
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
};

export type OrderBill = {
  orderId: string;
  locale: Locale;
  code: string;
  createdAt: Date;
  customerName: string;
  phone: string;
  email: string | null;
  address: string;
  fulfillment: string;
  deliveryDate: string | null;
  deliveryTime: string | null;
  paymentStatus: string;
  paymentMethod: string | null;
  depositAmount: number;
  remain: number;
  subtotal: number;
  deliveryFee: number;
  deliveryKm: number | null;
  total: number;
  lines: OrderBillLine[];
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  trackingToken: string | null;
  citySlug: string | null;
  sellerName: string;
  sellerTaxCode: string;
  sellerAddress: string;
  sellerPhone: string;
  sellerEmail: string;
};

export function billLocale(locale?: string | null): Locale {
  return locale && isLocale(locale) ? locale : "vi";
}

export function usableBillValue(value?: string | null) {
  const text = (value || "").trim();
  return text && text !== "—" && text !== "-" ? text : "";
}

export function billDisplayDate(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

/** Keep city names together when a receipt line wraps. */
export function billPlaceText(value: string) {
  return value
    .replaceAll("Thành phố Đà Nẵng", "Thành\u00A0phố\u00A0Đà\u00A0Nẵng")
    .replaceAll("Đà Nẵng", "Đà\u00A0Nẵng")
    .replaceAll("Da Nang", "Da\u00A0Nang")
    .replaceAll("Thành phố Đà Lạt", "Thành\u00A0phố\u00A0Đà\u00A0Lạt")
    .replaceAll("Đà Lạt", "Đà\u00A0Lạt")
    .replaceAll("Da Lat", "Da\u00A0Lat")
    .replaceAll("Lâm Đồng", "Lâm\u00A0Đồng")
    .replaceAll("Lam Dong", "Lam\u00A0Dong");
}

export async function loadOrderBill(orderId: string): Promise<OrderBill | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      branch: { include: { city: true } },
    },
  });
  if (!order) return null;
  return billFromOrder(order);
}

export async function loadOrderBillByToken(
  token: string,
): Promise<OrderBill | null> {
  const order = await prisma.order.findFirst({
    where: { trackingToken: token },
    include: {
      items: true,
      branch: { include: { city: true } },
    },
  });
  if (!order) return null;
  return billFromOrder(order);
}

function billFromOrder(order: {
  id: string;
  locale: string;
  reference: string;
  saleCode: string | null;
  createdAt: Date;
  customerName: string;
  phone: string;
  email: string | null;
  address: string;
  fulfillment: string;
  deliveryDate: string | null;
  deliveryTime: string | null;
  paymentStatus: string;
  paymentMethod: string | null;
  depositAmount: number;
  deliveryTotal: number;
  subtotal: number;
  deliveryFee: number | null;
  deliveryKm: number | null;
  trackingToken: string | null;
  items: Array<{ name: string; qty: number; price: number }>;
  branch: {
    addressVi: string | null;
    addressEn: string | null;
    city: { slug: string; nameVi: string; nameEn: string } | null;
  } | null;
  sellerSnapshot?: string | null;
}): OrderBill {
  const locale = billLocale(order.locale);
  const studio = LEGAL_SELLER.studios.find(
    (row) => row.slug === order.branch?.city?.slug,
  );
  const frozen = parseSellerSnapshot(order.sellerSnapshot);
  const sellerName = frozen
    ? sellerDisplayName(frozen, locale)
    : LEGAL_SELLER.legalNameVi;
  const sellerTaxCode = frozen?.taxCode || (frozen ? "" : LEGAL_SELLER.taxCode);
  const sellerAddress = frozen
    ? locale === "vi"
      ? frozen.addressVi
      : frozen.addressEn || frozen.addressVi
    : LEGAL_SELLER.addressVi;
  const sellerPhone = frozen?.phoneDisplay || (frozen ? "" : LEGAL_SELLER.phoneDisplay);
  const sellerEmail = frozen?.email || (frozen ? "" : LEGAL_SELLER.email);
  return {
    orderId: order.id,
    locale,
    code: order.saleCode || order.reference,
    createdAt: order.createdAt,
    customerName: order.customerName,
    phone: order.phone,
    email: order.email,
    address: order.address,
    fulfillment: order.fulfillment,
    deliveryDate: order.deliveryDate,
    deliveryTime: order.deliveryTime,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    depositAmount: order.depositAmount,
    remain: remainAmount({
      deliveryTotal: order.deliveryTotal,
      paymentStatus: order.paymentStatus,
      depositAmount: order.depositAmount,
    }),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee ?? 0,
    deliveryKm: order.deliveryKm,
    total: order.deliveryTotal,
    lines: order.items.map((item) => ({
      name: item.name,
      qty: item.qty,
      unitPrice: item.price,
      lineTotal: item.price * item.qty,
    })),
    branchName:
      locale === "vi"
        ? studio?.nameVi || order.branch?.city?.nameVi || "Sisters Flowers"
        : studio?.nameEn || order.branch?.city?.nameEn || "Sisters Flowers",
    branchAddress:
      locale === "vi"
        ? studio?.addressVi || order.branch?.addressVi || LEGAL_SELLER.addressVi
        : studio?.addressEn || order.branch?.addressEn || LEGAL_SELLER.addressEn,
    branchPhone: sellerPhone || LEGAL_SELLER.phoneDisplay,
    trackingToken: order.trackingToken,
    citySlug: order.branch?.city?.slug || null,
    sellerName,
    sellerTaxCode,
    sellerAddress,
    sellerPhone,
    sellerEmail,
  };
}

export function billPdfFilename(bill: OrderBill) {
  return `Sisters-Flowers-${bill.code}.pdf`;
}
