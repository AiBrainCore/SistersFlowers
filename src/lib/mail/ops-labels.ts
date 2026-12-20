/** Vietnamese presentation labels for internal order mail. DB values stay unchanged. */

const PAYMENT_STATUS: Record<string, string> = {
  unpaid: "Chưa thanh toán",
  pending: "Chờ xác nhận thanh toán",
  deposit: "Đã đặt cọc",
  paid: "Đã thanh toán đầy đủ",
  cod: "Thanh toán khi nhận hàng",
  expired: "Thanh toán hết hạn",
  refunded: "Đã hoàn tiền",
  partial: "Đã thanh toán một phần",
};

const PAYMENT_METHOD: Record<string, string> = {
  vietqr: "Chuyển khoản VietQR",
  payos: "PayOS",
  whatsapp: "Thỏa thuận qua WhatsApp",
  cash: "Tiền mặt",
  other: "Khác",
  cod: "Thanh toán khi nhận hàng",
  deposit: "Đặt cọc",
  paid: "Đã thanh toán đầy đủ",
  unpaid: "Chưa thanh toán",
};

const FULFILLMENT: Record<string, string> = {
  pickup: "Nhận tại cửa hàng",
  delivery: "Giao hàng",
};

const SOURCE: Record<string, string> = {
  shop: "Đơn online",
  studio: "Đơn thủ công",
  workshop: "Workshop",
};

const LOCALE: Record<string, string> = {
  vi: "Tiếng Việt",
  en: "English",
  ru: "Русский",
  ko: "한국어",
  zh: "中文",
};

const WORKFLOW: Record<string, string> = {
  new: "Mới",
  awaiting_payment: "Chờ thanh toán",
  awaiting_arrangement: "Chờ sắp xếp giao hàng",
  confirmed: "Đã xác nhận",
  making: "Đang làm",
  ready: "Sẵn sàng",
  ready_for_pickup: "Sẵn sàng để nhận",
  ready_for_dispatch: "Sẵn sàng để giao",
  delivered: "Đã giao / đã nhận",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  exception: "Ngoại lệ",
};

function cityName(slug?: string | null) {
  const key = (slug || "").toLowerCase();
  if (key.includes("dalat") || key.includes("da-lat")) return "Đà Lạt";
  if (key.includes("danang") || key.includes("da-nang")) return "Đà Nẵng";
  return "";
}

export function labelPaymentStatus(value?: string | null) {
  const key = (value || "").trim().toLowerCase();
  return PAYMENT_STATUS[key] || (key ? "Trạng thái thanh toán khác" : "—");
}

export function labelPaymentMethod(value?: string | null) {
  const key = (value || "").trim().toLowerCase();
  return PAYMENT_METHOD[key] || (key ? "Phương thức khác" : "—");
}

export function labelFulfillment(value?: string | null) {
  const key = (value || "").trim().toLowerCase();
  return FULFILLMENT[key] || (key ? "Hình thức khác" : "—");
}

export function labelOrderSource(value?: string | null) {
  const key = (value || "").trim().toLowerCase();
  return SOURCE[key] || (key ? "Nguồn khác" : "—");
}

export function labelCustomerLocale(value?: string | null) {
  const key = (value || "").trim().toLowerCase();
  return LOCALE[key] || (key ? "Ngôn ngữ khác" : "—");
}

export function labelWorkflowStatus(value?: string | null) {
  const key = (value || "").trim().toLowerCase();
  return WORKFLOW[key] || (key ? "Trạng thái đơn khác" : "—");
}

export function labelZone(zone?: string | null, citySlug?: string | null) {
  const raw = (zone || "").trim();
  if (!raw) return "—";
  const city = cityName(citySlug) || cityName(raw);
  if (raw.startsWith("pickup:")) {
    return city ? `Nhận tại cửa hàng ${city}` : "Nhận tại cửa hàng";
  }
  if (raw.startsWith("studio:")) {
    return city ? `Giao hàng ${city}` : "Giao hàng";
  }
  return raw;
}

export function formatOpsDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function formatOpsDay(value?: string | null) {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }
  return formatOpsDateTime(value);
}

export function amountReceived(input: {
  paymentStatus?: string | null;
  depositAmount?: number | null;
  deliveryTotal: number;
}) {
  if (input.paymentStatus === "paid") return Math.max(0, input.deliveryTotal);
  if (input.paymentStatus === "deposit") {
    return Math.max(0, Math.round(input.depositAmount || 0));
  }
  return 0;
}

export function outstandingBalance(input: {
  paymentStatus?: string | null;
  depositAmount?: number | null;
  deliveryTotal: number;
}) {
  if (input.paymentStatus === "paid") return 0;
  if (input.paymentStatus === "cod") return Math.max(0, input.deliveryTotal);
  if (input.paymentStatus === "deposit") {
    return Math.max(
      0,
      input.deliveryTotal - Math.max(0, Math.round(input.depositAmount || 0)),
    );
  }
  return Math.max(0, input.deliveryTotal);
}
