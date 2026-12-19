import { createHash } from "node:crypto";
import { BRAND } from "@/lib/brand";
import { mailPublicSiteUrl } from "@/lib/mail/config";
import { escapeHtml } from "@/lib/mail/layout";
import { unsubscribeUrl } from "@/lib/mail/unsubscribe";
import {
  B2B_FROM_EMAIL,
  B2B_REPLY_TO_EMAIL,
} from "@/lib/b2b/config";
import {
  HOTEL_INTRO_TEMPLATE_KEY,
  HOTEL_INTRO_TEMPLATE_VERSION,
} from "@/lib/b2b/types";

export const HOTEL_INTRO_SUBJECT =
  "Hoa tươi định kỳ và sản phẩm chào đón khách | Sisters Flowers";

const COLORS = {
  citrus: "#b0542c",
  accent: "#8d3e1b",
  forest: "#1a1714",
  cream: "#fff4eb",
  mist: "#f5ebe3",
  paper: "#ffffff",
  muted: "#534942",
  line: "#e8d9cc",
  ink: "#24201d",
} as const;

export type HotelIntroRenderInput = {
  companyName: string;
  toEmail: string;
  /** Prefer cid: for real send; https for admin HTML preview. */
  useCidAssets?: boolean;
};

function assetSrc(useCid: boolean) {
  return useCid
    ? "cid:sf-wordmark"
    : mailPublicSiteUrl(BRAND.emailWordmarkWhite);
}

/**
 * Approved hotel-intro-vi v1 body + signature layout.
 * companyName is HTML-escaped. Missing companyName blocks send upstream.
 */
export function renderHotelIntroVi(input: HotelIntroRenderInput): {
  subject: string;
  html: string;
  text: string;
  templateKey: string;
  templateVersion: number;
  fromEmail: string;
  replyToEmail: string;
  fingerprint: string;
} {
  const companyName = input.companyName.trim();
  if (!companyName) {
    throw new Error("missing_company_name");
  }
  const useCid = input.useCidAssets !== false;
  const logoSrc = assetSrc(useCid);
  const unsub = unsubscribeUrl(input.toEmail, "vi");
  const safeCompany = escapeHtml(companyName);

  const bodyParagraphs = [
    `Kính gửi Quý Khách sạn ${safeCompany},`,
    `Sisters Flowers có cửa hàng tại Đà Nẵng và Đà Lạt. Chúng tôi muốn tìm hiểu xem Quý Khách sạn có nhu cầu đặt hoa tươi định kỳ hoặc chuẩn bị thiệp chào mừng và quà tặng riêng cho khách lưu trú hay không. Chúng tôi có thể phục vụ tại cả hai thành phố.`,
    `<strong style="color:${COLORS.accent};">Hoa tươi cho khách sạn và khách lưu trú. </strong>Chúng tôi thực hiện các mẫu hoa trang trí sảnh và quầy lễ tân, hoa để bàn dáng thấp cho nhà hàng và bó hoa dành tặng khách vào những dịp đặc biệt. Chúng tôi có thể giao hoa cho từng sự kiện hoặc thay hoa định kỳ vào những ngày đã thống nhất. Để đề xuất mẫu phù hợp, chúng tôi mong được biết vị trí đặt hoa, loại hoa và màu sắc Quý Khách sạn ưa thích, cũng như tần suất cần thay hoa.`,
    `<strong style="color:${COLORS.accent};">Thiệp chào mừng, hộp quà và đế cắm thẻ. </strong>Chúng tôi có thể chuẩn bị thiệp chào mừng ghi tên từng khách, hộp quà mang logo khách sạn và thẻ mã QR đặt trong phòng. Khách có thể quét mã để xem thực đơn bữa sáng, thông tin về các dịch vụ của khách sạn hoặc đặt lịch spa. Chúng tôi cũng có thể làm đế cắm thẻ bằng công nghệ in 3D. Khi cần cập nhật thông tin, Quý Khách sạn chỉ cần thay thẻ và giữ lại đế. Ngoài ra, chúng tôi có thể làm bảng số bàn cho nhà hàng hoặc sự kiện. Quý Khách sạn có thể đặt riêng các sản phẩm này mà không cần đặt hoa.`,
    `Nếu quan tâm, Quý Khách sạn chỉ cần phản hồi ngắn gọn về sản phẩm hoặc dịch vụ cần dùng, cùng vị trí sử dụng hoặc dịp tổ chức. Nếu đã có dự kiến về số lượng, màu sắc hoặc tần suất giao hàng, xin vui lòng cho chúng tôi biết thêm. Dựa trên nhu cầu thực tế, Sisters Flowers sẽ gửi đề xuất cụ thể kèm mẫu tham khảo, báo giá và điều kiện cung ứng.`,
    `Nếu bộ phận khác phụ trách việc mua sắm các sản phẩm và dịch vụ này, chúng tôi rất cảm ơn Quý Khách sạn đã chuyển tiếp email đến người phụ trách.`,
  ];

  const bodyHtml = bodyParagraphs
    .map((p) => `<p style="margin:0 0 16px 0;">${p}</p>`)
    .join("");

  const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sisters Flowers</title>
<style>@media only screen and (max-width: 480px) { .sf-shell { padding:0 !important; } .sf-content { padding:21px 19px !important; } .sf-header { padding:22px 19px 16px !important; } .sf-sign { padding:10px 19px 11px !important; } }@media only screen and (max-width:410px) { .sf-sign-left, .sf-sign-right { display:block !important; width:100% !important; text-align:left !important; padding-right:0 !important; } .sf-sign-right { padding-top:8px !important; } }</style></head>
<body style="margin:0;background:${COLORS.mist};">
<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" bgcolor="${COLORS.mist}"><tr>
<td class="sf-shell" align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="560" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" bgcolor="${COLORS.paper}" style="max-width:560px;border:1px solid ${COLORS.line};border-radius:16px;overflow:hidden;">
<tr><td class="sf-header" bgcolor="${COLORS.citrus}" align="center" style="padding:28px 28px 22px;background:${COLORS.citrus};">
<img src="${escapeHtml(logoSrc)}" width="220" height="38" alt="Sisters Flowers" style="display:block;width:220px;margin:0 auto;max-width:100%;height:auto;border:0;color:#ffffff;font:17px Georgia,serif;">
</td></tr>
<tr><td class="sf-content" style="padding:20px 28px 8px 28px;color:${COLORS.forest};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.58;text-align:left;">${bodyHtml}</td></tr>
<tr><td class="sf-sign" bgcolor="${COLORS.cream}" style="border-top:1px solid ${COLORS.line};padding:12px 28px 13px;color:${COLORS.muted};font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.46;">
<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="table-layout:fixed;"><tr>
<td width="54%" class="sf-sign-left" align="left" valign="top" style="padding:0 8px 0 0;font-size:13px;line-height:1.46;color:${COLORS.muted};">
Trân trọng,<br><strong style="color:${COLORS.ink};">Đinh Thị Thu Tình</strong> &middot; Giám đốc<br>
032 745 3536 &middot; 0904 985 761<br>
<a href="mailto:${B2B_FROM_EMAIL}" style="color:${COLORS.accent};text-decoration:underline;">${B2B_FROM_EMAIL}</a></td>
<td width="46%" class="sf-sign-right" align="right" valign="bottom" style="padding:0;font-size:11px;line-height:1.6;color:${COLORS.muted};">
<strong>CÔNG TY TNHH SISTERS FLOWERS</strong><br>Mã số doanh nghiệp: 0402369164<br>
<a href="https://sistersflowers.vn" style="color:${COLORS.accent};text-decoration:underline;">https://sistersflowers.vn</a></td>
</tr></table>
<p style="margin:12px 0 0;font-size:11px;line-height:1.5;color:${COLORS.muted};">
Nếu Quý Khách sạn không muốn nhận email giới thiệu dịch vụ từ Sisters Flowers,
<a href="${escapeHtml(unsub)}" style="color:${COLORS.accent};text-decoration:underline;">hủy đăng ký tại đây</a>.
</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;

  const text = [
    `Kính gửi Quý Khách sạn ${companyName},`,
    "",
    "Sisters Flowers có cửa hàng tại Đà Nẵng và Đà Lạt. Chúng tôi muốn tìm hiểu xem Quý Khách sạn có nhu cầu đặt hoa tươi định kỳ hoặc chuẩn bị thiệp chào mừng và quà tặng riêng cho khách lưu trú hay không. Chúng tôi có thể phục vụ tại cả hai thành phố.",
    "",
    "Hoa tươi cho khách sạn và khách lưu trú. Chúng tôi thực hiện các mẫu hoa trang trí sảnh và quầy lễ tân, hoa để bàn dáng thấp cho nhà hàng và bó hoa dành tặng khách vào những dịp đặc biệt. Chúng tôi có thể giao hoa cho từng sự kiện hoặc thay hoa định kỳ vào những ngày đã thống nhất. Để đề xuất mẫu phù hợp, chúng tôi mong được biết vị trí đặt hoa, loại hoa và màu sắc Quý Khách sạn ưa thích, cũng như tần suất cần thay hoa.",
    "",
    "Thiệp chào mừng, hộp quà và đế cắm thẻ. Chúng tôi có thể chuẩn bị thiệp chào mừng ghi tên từng khách, hộp quà mang logo khách sạn và thẻ mã QR đặt trong phòng. Khách có thể quét mã để xem thực đơn bữa sáng, thông tin về các dịch vụ của khách sạn hoặc đặt lịch spa. Chúng tôi cũng có thể làm đế cắm thẻ bằng công nghệ in 3D. Khi cần cập nhật thông tin, Quý Khách sạn chỉ cần thay thẻ và giữ lại đế. Ngoài ra, chúng tôi có thể làm bảng số bàn cho nhà hàng hoặc sự kiện. Quý Khách sạn có thể đặt riêng các sản phẩm này mà không cần đặt hoa.",
    "",
    "Nếu quan tâm, Quý Khách sạn chỉ cần phản hồi ngắn gọn về sản phẩm hoặc dịch vụ cần dùng, cùng vị trí sử dụng hoặc dịp tổ chức. Nếu đã có dự kiến về số lượng, màu sắc hoặc tần suất giao hàng, xin vui lòng cho chúng tôi biết thêm. Dựa trên nhu cầu thực tế, Sisters Flowers sẽ gửi đề xuất cụ thể kèm mẫu tham khảo, báo giá và điều kiện cung ứng.",
    "",
    "Nếu bộ phận khác phụ trách việc mua sắm các sản phẩm và dịch vụ này, chúng tôi rất cảm ơn Quý Khách sạn đã chuyển tiếp email đến người phụ trách.",
    "",
    "Trân trọng,",
    "Đinh Thị Thu Tình",
    "Giám đốc | Sisters Flowers",
    "032 745 3536 · 0904 985 761",
    B2B_FROM_EMAIL,
    "https://sistersflowers.vn",
    "",
    "CÔNG TY TNHH SISTERS FLOWERS",
    "Mã số doanh nghiệp: 0402369164",
    "",
    `Hủy đăng ký: ${unsub}`,
  ].join("\n");

  const fingerprint = createHash("sha256")
    .update(
      [
        HOTEL_INTRO_TEMPLATE_KEY,
        String(HOTEL_INTRO_TEMPLATE_VERSION),
        input.toEmail.trim().toLowerCase(),
        HOTEL_INTRO_SUBJECT,
        companyName,
        text,
      ].join("|"),
    )
    .digest("hex");

  return {
    subject: HOTEL_INTRO_SUBJECT,
    html,
    text,
    templateKey: HOTEL_INTRO_TEMPLATE_KEY,
    templateVersion: HOTEL_INTRO_TEMPLATE_VERSION,
    fromEmail: B2B_FROM_EMAIL,
    replyToEmail: B2B_REPLY_TO_EMAIL,
    fingerprint,
  };
}
