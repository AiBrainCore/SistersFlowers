/**
 * Past Christmas mini-tree workshop at Sisters Flowers Da Nang studio (shop).
 * Idempotent upsert — archive history + SEO that we host workshops in-house.
 *
 *   node scripts/seed-workshop-studio-past.mjs
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SLUG = "christmas-mini-tree-danang-studio-2026";

/** Page 1 — event-specific AI/print banner for the shop workshop. */
const BANNER_WORKSHOP =
  "/workshops/christmas-mini-tree-danang-studio-2026/banner-workshop.jpg";
/** Page 2 — shared Da Nang city promo. */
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
    coverImage: BANNER_WORKSHOP,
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
      "Flower workshop at our Da Nang shop (53 Lương Nhữ Hộc): mini Christmas tree with Sisters Flowers florists — 29 Nov 2026, 10:00–13:00, from ₫700,000. Past event; more studio workshops coming.",
      "Workshop hoa tại tiệm Đà Nẵng (53 Lương Nhữ Hộc): cây thông mini cùng florist Sisters Flowers — 29/11/2026, 10:00–13:00, từ ₫700.000. Sự kiện đã diễn ra; thêm workshop tại studio sắp tới.",
      "Воркшоп в магазине Дананга — 29.11.2026, 10:00–13:00, от ₫700.000.",
      "다낭 매장 워크숍 — 2026.11.29 10:00–13:00, ₫700,000부터.",
    ),
    description: L(
      "On 29 November 2026 (10:00–13:00) we hosted a Christmas mini-tree morning inside Sisters Flowers Da Nang — our florist shop at 53 Lương Nhữ Hộc, Hòa Cường. Guests decorated a potted mini tree with florist help, lights and ornaments, then took it home. Refreshments were included. Small group in the studio — Sisters Flowers craft as a hands-on workshop at the shop. Photos from the day are on our Facebook page.",
      "Ngày 29/11/2026 (10:00–13:00) chúng tôi tổ chức buổi sáng trang trí cây thông mini tại tiệm Sisters Flowers Đà Nẵng — 53 Lương Nhữ Hộc, Hòa Cường. Khách trang trí cây mini trong chậu với florist, đèn và phụ kiện, rồi mang về. Có đồ đãi nhẹ (refreshments included). Nhóm nhỏ trong studio. Ảnh buổi workshop đã đăng trên Facebook của tiệm.",
      "29 ноября 2026, 10:00–13:00 — воркшоп мини-ёлки в Sisters Flowers Đà Nẵng, 53 Lương Nhữ Hộc. Угощение включено.",
      "2026년 11월 29일 10:00–13:00 — Sisters Flowers 다낭 매장 미니 트리 워크숍. 다과 포함.",
    ),
    program: L(
      "10:00 Welcome at Sisters Flowers Da Nang shop\n10:15 Short hello with the florists\n10:25 Demo, then decorate your mini tree\n12:20 Photos\n12:30 Pack to take home\n13:00 Done\n\nAbout three hours at our studio — 53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng (Open map near the top of this page).",
      "10:00 Chào đón tại tiệm Sisters Flowers Đà Nẵng\n10:15 Chào ngắn với florist\n10:25 Demo, rồi trang trí cây mini\n12:20 Chụp ảnh\n12:30 Đóng gói mang về\n13:00 Kết thúc\n\nKhoảng ba giờ tại studio — 53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng (mở bản đồ ở phần đầu trang).",
      "10:00 Встреча\n10:15 Intro\n10:25 Декор\n12:20 Фото\n12:30 Упаковка\n13:00 Конец\n\n53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng.",
      "10:00 매장 환영\n10:15 인사\n10:25 장식\n12:20 사진\n12:30 포장\n13:00 종료\n\n53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng.",
    ),
    whatYouGet: L(
      "• Mini Christmas tree in a pot — take home\n• String lights & decorations\n• Florist help at our Da Nang shop\n• Refreshments included\n• Sisters Flowers certificate at the end",
      "• Cây thông mini trong chậu — mang về\n• Dây đèn & phụ kiện\n• Florist hỗ trợ tại tiệm Đà Nẵng\n• Đồ đãi nhẹ included\n• Chứng nhận Sisters Flowers khi kết thúc",
      "• Мини-ёлка в горшке\n• Гирлянда и украшения\n• Флорист в магазине\n• Угощение включено\n• Сертификат Sisters Flowers",
      "• 화분 미니 트리\n• 조명·장식\n• 다낭 매장 플로리스트 도움\n• 다과 포함\n• Sisters Flowers 수료증",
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
      "Thank you to everyone who joined us on 29 Nov. Photos from the morning are on Facebook — Sisters Flowers Da Nang. We’ll keep adding studio workshops here. Tag us when you share: https://www.facebook.com/sistersflowers.danang",
      "Cảm ơn các bạn đã đến ngày 29/11. Ảnh buổi sáng đã đăng trên Facebook Sisters Flowers Đà Nẵng. Chúng tôi sẽ tiếp tục đăng workshop tại studio. Gắn tag khi chia sẻ: https://www.facebook.com/sistersflowers.danang",
      "Спасибо гостям 29.11. Фото — на Facebook Sisters Flowers Đà Nẵng.",
      "11/29 참석해 주신 분들 감사합니다. 사진은 Facebook Sisters Flowers 다낭에 올렸습니다.",
    ),
    certificateEnabled: true,
    certificateName: L(
      "Certificate of Creative Experience",
      "Chứng nhận trải nghiệm sáng tạo",
      "Сертификат творческого опыта",
      "크리에이티브 체험 수료증",
    ),
    certificateDesc: L(
      "Guests received a Sisters Flowers keepsake certificate at the end of the morning.",
      "Cuối buổi sáng khách nhận chứng nhận lưu niệm Sisters Flowers.",
      "В конце утра гости получили сертификат Sisters Flowers.",
      "오전 마무리 시 Sisters Flowers 기념 수료증을 드렸습니다.",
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
        "1 guest · 1 tree · refreshments included",
        "1 người · 1 cây · đồ đãi nhẹ included",
        "1 гость · 1 ёлка · угощение включено",
        "1명 · 트리 1 · 다과 포함",
      ),
      priceVnd: 700_000,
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
  ];

  const sessions = [
    {
      sessionDate: new Date("2026-11-29T03:00:00.000Z"),
      startTime: "10:00",
      capacity: 12,
      sortOrder: 0,
      label: L(
        "Saturday 29 Nov · 10:00–13:00",
        "Thứ Bảy 29/11 · 10:00–13:00",
        "Суббота 29.11 · 10:00–13:00",
        "11/29(토) · 10:00–13:00",
      ),
    },
  ];

  const media = [
    {
      kind: "image",
      url: BANNER_WORKSHOP,
      alt: L(
        "Christmas Mini Tree — workshop face (page 1)",
        "Christmas Mini Tree — mặt workshop (trang 1)",
        "Сторона воркшопа (стр. 1)",
        "워크숍 면 (1쪽)",
      ),
      sortOrder: 0,
    },
    {
      kind: "image",
      url: BANNER_STUDIO,
      alt: L(
        "Sisters Flowers Da Nang — shared city promo (page 2)",
        "Sisters Flowers Đà Nẵng — promo studio (trang 2)",
        "Промо Дананга (стр. 2)",
        "다낭 프로모 (2쪽)",
      ),
      sortOrder: 1,
    },
    {
      kind: "booklet",
      url: BANNER_WORKSHOP,
      alt: L("Workshop banner image", "Ảnh banner workshop", "Баннер воркшопа", "워크숍 배너"),
      sortOrder: 2,
    },
    {
      kind: "booklet",
      url: BANNER_STUDIO_PDF,
      alt: L("Da Nang studio PDF", "PDF studio Đà Nẵng", "PDF Дананга", "다낭 PDF"),
      sortOrder: 3,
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
      sortOrder: 4,
    },
    {
      kind: "certificate",
      url: CERTIFICATE_PDF,
      alt: L("Certificate PDF", "PDF chứng nhận", "PDF сертификата", "수료증 PDF"),
      sortOrder: 5,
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

  for (const obsolete of ["couple", "family", "two-trees"]) {
    const row = existing.packages.find((p) => p.slug === obsolete);
    if (row) {
      await prisma.workshopPackage.update({
        where: { id: row.id },
        data: { active: false },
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
