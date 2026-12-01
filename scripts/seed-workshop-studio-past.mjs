/**
 * Past Christmas mini-tree workshop at Sisters Flowers Da Nang studio (shop).
 * Idempotent upsert — archive history + SEO that we host workshops in-house.
 *
 *   node scripts/seed-workshop-studio-past.mjs
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SLUG = "christmas-mini-tree-danang-studio-2026";

const BANNER_STUDIO = "/workshops/shared/banner-danang.jpg";
const BANNER_STUDIO_PDF = "/workshops/shared/banner-danang.pdf";
const CERTIFICATE_IMG = "/workshops/shared/certificate-a4.jpg";
const CERTIFICATE_PDF = "/workshops/shared/certificate-a4.pdf";

/** Sisters Flowers Da Nang GBP — Place ID from studio-contacts (not a guest short link). */
const MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=Sisters%20Flowers%20Shop&query_place_id=ChIJR3OPOi4ZQjERSv5_hslH2oQ";

function L(en, vi, ru = "", ko = "") {
  return { en, vi, ru, ko };
}

async function main() {
  const data = {
    slug: SLUG,
    status: "past",
    accentColor: "#C24712",
    organizerName: "Sisters Flowers",
    citySlug: "danang",
    venueName: "Sisters Flowers Da Nang",
    venueAddress: "53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng",
    venueAddressConfirmed: true,
    mapsUrl: MAPS_URL,
    coverImage: BANNER_STUDIO,
    coverAlt: L(
      "Christmas mini-tree workshop at Sisters Flowers Da Nang shop",
      "Workshop cây thông mini tại tiệm Sisters Flowers Đà Nẵng",
      "Воркшоп мини-ёлки в магазине Sisters Flowers Đà Nẵng",
      "Sisters Flowers 다낭 매장 미니 트리 워크숍",
    ),
    title: L(
      "Christmas Mini Tree Workshop — Sisters Flowers Da Nang",
      "Workshop cây thông mini — Sisters Flowers Đà Nẵng",
      "Воркшоп мини-ёлки — Sisters Flowers Đà Nẵng",
      "미니 크리스마스 트리 워크숍 — Sisters Flowers 다낭",
    ),
    excerpt: L(
      "Flower workshop at our Da Nang shop (53 Lương Nhữ Hộc): decorate a mini Christmas tree with Sisters Flowers florists — 29 Nov 2026. Past event; more studio workshops coming.",
      "Workshop hoa tại tiệm Đà Nẵng (53 Lương Nhữ Hộc): trang trí cây thông mini cùng florist Sisters Flowers — 29/11/2026. Sự kiện đã diễn ra; thêm workshop tại studio sắp tới.",
      "Цветочный воркшоп в магазине Дананга (53 Lương Nhữ Hộc) — 29.11.2026. Архив; новые студийные воркшопы скоро.",
      "다낭 매장(53 Lương Nhữ Hộc) 플로워 워크숍 — 2026.11.29. 지난 행사; 스튜디오 워크숍 이어집니다.",
    ),
    description: L(
      "On 29 November 2026 we hosted a Christmas mini-tree afternoon inside Sisters Flowers Da Nang — our own florist shop at 53 Lương Nhữ Hộc, Hòa Cường. Guests decorated an 80–90 cm potted tree with florist help, lights and ornaments, then took it home. Soft drink and a small snack were included. Small group in the studio — the same Sisters Flowers craft you know from our bouquets, as a hands-on workshop at the shop.",
      "Ngày 29/11/2026 chúng tôi tổ chức buổi chiều trang trí cây thông mini ngay tại tiệm Sisters Flowers Đà Nẵng — 53 Lương Nhữ Hộc, Hòa Cường. Khách trang trí cây 80–90 cm trong chậu với florist, đèn và phụ kiện, rồi mang về. Có đồ uống nhẹ và bánh nhỏ. Nhóm nhỏ trong studio — cùng tinh thần bó hoa Sisters Flowers, dưới dạng workshop tại tiệm.",
      "29 ноября 2026 — воркшоп мини-ёлки в нашем магазине Sisters Flowers Đà Nẵng, 53 Lương Nhữ Hộc.",
      "2026년 11월 29일 — Sisters Flowers 다낭 매장(53 Lương Nhữ Hộc)에서 미니 트리 워크숍을 진행했습니다.",
    ),
    program: L(
      "14:00 Welcome at Sisters Flowers Da Nang shop\n14:15 Short hello with the florists\n14:25 Demo, then decorate your mini tree\n15:40 Photos\n15:50 Pack to take home\n17:00 Done\n\nAbout three hours at our studio — 53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng (Open map near the top of this page).",
      "14:00 Chào đón tại tiệm Sisters Flowers Đà Nẵng\n14:15 Chào ngắn với florist\n14:25 Demo, rồi trang trí cây mini\n15:40 Chụp ảnh\n15:50 Đóng gói mang về\n17:00 Kết thúc\n\nKhoảng ba giờ tại studio — 53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng (mở bản đồ ở phần đầu trang).",
      "14:00 Встреча в магазине\n14:15 Intro\n14:25 Декор\n15:40 Фото\n15:50 Упаковка\n17:00 Конец\n\n53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng.",
      "14:00 매장 환영\n14:15 인사\n14:25 장식\n15:40 사진\n15:50 포장\n17:00 종료\n\n53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng.",
    ),
    whatYouGet: L(
      "• Mini Christmas tree in a pot (~80–90 cm) — take home\n• String lights on the tree\n• Decorations to style your way\n• Florist help at your table in our Da Nang shop\n• Soft drink + small snack\n• Sisters Flowers certificate at the end",
      "• Cây thông mini trong chậu (~80–90 cm) — mang về\n• Dây đèn trên cây\n• Phụ kiện trang trí\n• Florist hỗ trợ tại tiệm Đà Nẵng\n• Đồ uống nhẹ + bánh nhỏ\n• Chứng nhận Sisters Flowers khi kết thúc",
      "• Мини-ёлка в горшке\n• Гирлянда и украшения\n• Флорист в магазине Дананга\n• Напиток + snack\n• Сертификат Sisters Flowers",
      "• 화분 미니 트리\n• 조명·장식\n• 다낭 매장 플로리스트 도움\n• 음료·스낵\n• Sisters Flowers 수료증",
    ),
    terms: L(
      "This workshop already took place at Sisters Flowers Da Nang. Registration is closed. Watch Upcoming for the next studio workshop at our shop.",
      "Workshop này đã diễn ra tại Sisters Flowers Đà Nẵng. Đăng ký đã đóng. Xem Upcoming để biết workshop studio tiếp theo tại tiệm.",
      "Воркшоп уже прошёл. Регистрация закрыта.",
      "이미 진행된 워크숍입니다. 등록이 마감되었습니다.",
    ),
    cancelPolicy: L(
      "Past event — no new bookings. For questions about future studio workshops, message Sisters Flowers Da Nang on Zalo or WhatsApp.",
      "Sự kiện đã qua — không nhận đăng ký mới. Hỏi về workshop studio sắp tới: nhắn Zalo / WhatsApp Sisters Flowers Đà Nẵng.",
      "Прошедшее событие. Вопросы о следующих воркшопах — Zalo / WhatsApp.",
      "지난 행사입니다. 다음 스튜디오 워크숍은 Zalo/WhatsApp으로 문의해 주세요.",
    ),
    paymentNotes: L(
      "Bookings for this date are closed. Future shop workshops use prepaid VietQR on this site when registration opens.",
      "Ngày này đã đóng đăng ký. Workshop tại tiệm sắp tới sẽ thanh toán VietQR trên trang này khi mở form.",
      "Запись закрыта. Будущие воркшопы — VietQR на сайте.",
      "이 날짜는 마감되었습니다. 다음 매장 워크숍은 사이트 VietQR로 결제합니다.",
    ),
    afterNotes: L(
      "Thank you to everyone who joined us at the Da Nang shop. We’ll keep adding studio workshops here — flower workshops at Sisters Flowers, not only partner venues. Tag us on Facebook when you share your tree: https://www.facebook.com/sistersflowers.danang",
      "Cảm ơn các bạn đã đến tiệm Đà Nẵng. Chúng tôi sẽ tiếp tục đăng workshop tại studio tại đây — workshop hoa tại Sisters Flowers, không chỉ ở địa điểm đối tác. Gắn tag Facebook khi chia sẻ cây: https://www.facebook.com/sistersflowers.danang",
      "Спасибо гостям магазина в Дананге. Новые студийные воркшопы появятся здесь.",
      "다낭 매장에 와 주신 분들 감사합니다. 스튜디오 워크숍을 계속 올립니다.",
    ),
    certificateEnabled: true,
    certificateName: L(
      "Certificate of Creative Experience",
      "Chứng nhận trải nghiệm sáng tạo",
      "Сертификат творческого опыта",
      "크리에이티브 체험 수료증",
    ),
    certificateDesc: L(
      "Guests received a Sisters Flowers keepsake certificate at the end of the afternoon.",
      "Cuối buổi chiều khách nhận chứng nhận lưu niệm Sisters Flowers.",
      "В конце дня гости получили сертификат Sisters Flowers.",
      "오후 마무리 시 Sisters Flowers 기념 수료증을 드렸습니다.",
    ),
    pendingFlags: {},
    sortOrder: 20,
    publishedAt: new Date("2026-11-20T03:00:00.000Z"),
  };

  const packages = [
    {
      slug: "individual",
      name: L("Individual", "Cá nhân", "Индивидуальный", "개인"),
      description: L(
        "1 guest · 1 tree · 1 drink · snack",
        "1 người · 1 cây · 1 đồ uống · snack",
        "1 гость · 1 ёлка · 1 напиток · snack",
        "1명 · 트리 1 · 음료 1 · 스낵",
      ),
      priceVnd: 1_000_000,
      priceConfirmed: true,
      adultsDefault: 1,
      childrenDefault: 0,
      treesIncluded: 1,
      drinksIncluded: 1,
      snacksIncluded: 1,
      certificatesCount: 1,
      extrasNote: L("", "", "", ""),
      active: true,
      sortOrder: 0,
    },
    {
      slug: "couple",
      name: L("Couple", "Cặp đôi", "Пара", "커플"),
      description: L(
        "2 adults · 1 shared tree · 2 drinks · snack",
        "2 người lớn · 1 cây chung · 2 đồ uống · snack",
        "2 взрослых · 1 ёлка · 2 напитка · snack",
        "성인 2 · 트리 1 · 음료 2 · 스낵",
      ),
      priceVnd: 1_100_000,
      priceConfirmed: true,
      adultsDefault: 2,
      childrenDefault: 0,
      treesIncluded: 1,
      drinksIncluded: 2,
      snacksIncluded: 2,
      certificatesCount: 2,
      extrasNote: L("", "", "", ""),
      active: true,
      sortOrder: 1,
    },
  ];

  const sessions = [
    {
      sessionDate: new Date("2026-11-29T12:00:00.000Z"),
      startTime: "14:00",
      capacity: 12,
      sortOrder: 0,
      label: L(
        "Saturday 29 Nov · 14:00–17:00",
        "Thứ Bảy 29/11 · 14:00–17:00",
        "Суббота 29.11 · 14:00–17:00",
        "11/29(토) · 14:00–17:00",
      ),
    },
  ];

  const media = [
    {
      kind: "image",
      url: BANNER_STUDIO,
      alt: L(
        "Sisters Flowers Da Nang — shop workshop venue",
        "Sisters Flowers Đà Nẵng — nơi tổ chức workshop tại tiệm",
        "Магазин Sisters Flowers Đà Nẵng",
        "Sisters Flowers 다낭 매장",
      ),
      sortOrder: 0,
    },
    {
      kind: "booklet",
      url: BANNER_STUDIO_PDF,
      alt: L("Da Nang studio PDF", "PDF studio Đà Nẵng", "PDF Дананга", "다낭 PDF"),
      sortOrder: 1,
    },
    {
      kind: "certificate",
      url: CERTIFICATE_IMG,
      alt: L(
        "Sisters Flowers workshop certificate",
        "Chứng nhận workshop Sisters Flowers",
        "Сертификат Sisters Flowers",
        "Sisters Flowers 수료증",
      ),
      sortOrder: 2,
    },
    {
      kind: "certificate",
      url: CERTIFICATE_PDF,
      alt: L("Certificate PDF", "PDF chứng nhận", "PDF сертификата", "수료증 PDF"),
      sortOrder: 3,
    },
  ];

  const existing = await prisma.workshop.findUnique({
    where: { slug: SLUG },
    include: { sessions: true, packages: true, media: true },
  });

  if (!existing) {
    const workshop = await prisma.workshop.create({
      data: {
        ...data,
        sessions: { create: sessions },
        packages: { create: packages },
        media: { create: media },
      },
    });
    console.log(`Created past studio workshop ${SLUG} → ${workshop.id}`);
    return;
  }

  await prisma.workshop.update({
    where: { id: existing.id },
    data,
  });

  for (const s of sessions) {
    const row = existing.sessions.find((x) => x.sortOrder === s.sortOrder);
    if (row) {
      await prisma.workshopSession.update({
        where: { id: row.id },
        data: {
          sessionDate: s.sessionDate,
          startTime: s.startTime,
          capacity: s.capacity,
          label: s.label,
        },
      });
    } else {
      await prisma.workshopSession.create({
        data: { ...s, workshopId: existing.id },
      });
    }
  }

  for (const p of packages) {
    const row = existing.packages.find((x) => x.slug === p.slug);
    if (row) {
      await prisma.workshopPackage.update({
        where: { id: row.id },
        data: p,
      });
    } else {
      await prisma.workshopPackage.create({
        data: { ...p, workshopId: existing.id },
      });
    }
  }

  await prisma.workshopMedia.deleteMany({
    where: {
      workshopId: existing.id,
      kind: { in: ["image", "booklet", "certificate"] },
    },
  });
  await prisma.workshopMedia.createMany({
    data: media.map((m) => ({ ...m, workshopId: existing.id })),
  });

  console.log(`Updated past studio workshop ${SLUG} → ${existing.id}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
