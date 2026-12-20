import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { mailPublicSiteUrl } from "@/lib/mail/config";
import type { Locale } from "@/i18n/config";

function secret() {
  return (
    process.env.MAIL_UNSUBSCRIBE_SECRET ||
    process.env.CUSTOMER_SESSION_SECRET ||
    process.env.ADMIN_SECRET ||
    "dev-mail-unsubscribe-secret"
  );
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Signed token so unsubscribe links cannot be forged for arbitrary addresses. */
export function signUnsubscribeToken(email: string) {
  const normalized = normalizeEmail(email);
  const sig = createHmac("sha256", secret())
    .update(`unsub:${normalized}`)
    .digest("base64url");
  return `${Buffer.from(normalized, "utf8").toString("base64url")}.${sig}`;
}

export function verifyUnsubscribeToken(token: string | null | undefined) {
  if (!token) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  let email = "";
  try {
    email = Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = signUnsubscribeToken(email).split(".")[1];
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return normalizeEmail(email);
}

export function unsubscribeUrl(email: string, locale: Locale = "en") {
  const token = signUnsubscribeToken(email);
  return mailPublicSiteUrl(
    `/${locale}/unsubscribe?token=${encodeURIComponent(token)}`,
  );
}

export async function isEmailSuppressed(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  try {
    const row = await prisma.emailSuppression.findUnique({
      where: { email: normalized },
    });
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function suppressEmail(
  email: string,
  source = "unsubscribe_link",
) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  return prisma.emailSuppression.upsert({
    where: { email: normalized },
    create: { email: normalized, source },
    update: { source },
  });
}

type UnsubscribeCopy = {
  sentTo: (email: string) => string;
  preferNot: string;
  link: string;
  standalone: string;
  pageTitle: string;
  pageBody: string;
  pageDone: string;
  pageInvalid: string;
  pageCta: string;
  pageConfirm: string;
};

export const unsubscribeCopy: Record<Locale, UnsubscribeCopy> = {
  en: {
    sentTo: (email: string) =>
      `This email was sent to ${email} because you contacted Sisters Flowers or placed an order on our website.`,
    preferNot:
      "If you would prefer not to receive emails from us in the future, please",
    link: "unsubscribe",
    standalone: "Unsubscribe",
    pageTitle: "Unsubscribe",
    pageBody:
      "You will no longer receive Sisters Flowers marketing or update emails at this address. Order receipts related to an active purchase may still be sent when needed.",
    pageDone: "You are unsubscribed.",
    pageInvalid: "This unsubscribe link is invalid or expired.",
    pageCta: "Back to shop",
    pageConfirm: "Confirm unsubscribe",
  },
  vi: {
    sentTo: (email: string) =>
      `Email này được gửi tới ${email} vì bạn đã liên hệ Sisters Flowers hoặc đặt hàng trên website.`,
    preferNot:
      "Nếu bạn không muốn nhận email từ chúng tôi trong tương lai, vui lòng",
    link: "hủy đăng ký",
    standalone: "Hủy đăng ký",
    pageTitle: "Hủy đăng ký email",
    pageBody:
      "Bạn sẽ không còn nhận email cập nhật / marketing từ Sisters Flowers tại địa chỉ này. Biên nhận đơn hàng đang xử lý vẫn có thể được gửi khi cần.",
    pageDone: "Bạn đã hủy đăng ký.",
    pageInvalid: "Liên kết hủy đăng ký không hợp lệ hoặc đã hết hạn.",
    pageCta: "Về cửa hàng",
    pageConfirm: "Xác nhận hủy đăng ký",
  },
  ru: {
    sentTo: (email: string) =>
      `Это письмо отправлено на ${email}, потому что вы связались с Sisters Flowers или оформили заказ на сайте.`,
    preferNot:
      "Если вы больше не хотите получать письма от нас, пожалуйста,",
    link: "отпишитесь",
    standalone: "Отписаться",
    pageTitle: "Отписка от рассылки",
    pageBody:
      "На этот адрес больше не будут приходить маркетинговые письма Sisters Flowers. Чеки по активным заказам всё ещё могут отправляться при необходимости.",
    pageDone: "Вы отписаны.",
    pageInvalid: "Ссылка для отписки недействительна или устарела.",
    pageCta: "В магазин",
    pageConfirm: "Подтвердить отписку",
  },
  ko: {
    sentTo: (email: string) =>
      `이 메일은 웹사이트에서 Sisters Flowers에 문의하거나 주문하셨기 때문에 ${email}(으)로 발송되었습니다.`,
    preferNot: "앞으로 Sisters Flowers 이메일을 받고 싶지 않다면",
    link: "수신 거부",
    standalone: "수신 거부",
    pageTitle: "이메일 수신 거부",
    pageBody:
      "이 주소로는 Sisters Flowers 마케팅/업데이트 메일이 더 이상 발송되지 않습니다. 진행 중인 주문 영수증은 필요할 때 계속 발송될 수 있습니다.",
    pageDone: "수신 거부가 완료되었습니다.",
    pageInvalid: "수신 거부 링크가 유효하지 않거나 만료되었습니다.",
    pageCta: "샵으로 돌아가기",
    pageConfirm: "수신 거부 확인",
  },
  zh: {
    sentTo: (email: string) =>
      `此邮件发送至 ${email}，因为您曾联系 Sisters Flowers 或在网站下单。`,
    preferNot: "如果您以后不想再收到我们的邮件，请",
    link: "取消订阅",
    standalone: "取消订阅",
    pageTitle: "取消订阅",
    pageBody:
      "该邮箱将不再收到 Sisters Flowers 的营销或更新邮件。进行中的订单回执在需要时仍可能发送。",
    pageDone: "您已取消订阅。",
    pageInvalid: "取消订阅链接无效或已过期。",
    pageCta: "返回商店",
    pageConfirm: "确认取消订阅",
  },
};
