/**
 * Christmas in Bloom 2026 — Sisters Flowers × SALA Apartment
 * Idempotent upsert (create or refresh content/prices/media).
 *
 *   node scripts/seed-workshop-christmas.mjs
 *
 * Customer-facing only — no partner commission / cost breakdown.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SLUG = "christmas-in-bloom-2026";

/** Page 1 — event-specific (swap per workshop). */
const BANNER_WORKSHOP = "/workshops/christmas-in-bloom-2026/banner-workshop.jpg";
const BANNER_WORKSHOP_PDF =
  "/workshops/christmas-in-bloom-2026/banner-workshop.pdf";
/** Page 2 — shared city promo (reuse across workshops). This event is Da Nang. */
const BANNER_STUDIO = "/workshops/shared/banner-danang.jpg";
const BANNER_STUDIO_PDF = "/workshops/shared/banner-danang.pdf";
/** Generic certificate template — issued after completing any workshop. */
const CERTIFICATE_IMG = "/workshops/shared/certificate-a4.jpg";
const CERTIFICATE_PDF = "/workshops/shared/certificate-a4.pdf";

const MAPS_URL =
  "https://www.google.com/maps/place/Sala+Apartment/@16.0967952,108.2303554,17z/data=!3m1!4b1!4m6!3m5!1s0x31421940e41feb6b:0xc5a6e03358e93034!8m2!3d16.0967952!4d108.2303554!16s%2Fg%2F11ryqyzhsn";

function L(en, vi, ru = "", ko = "") {
  return { en, vi, ru, ko };
}

async function main() {
  const data = {
    slug: SLUG,
    status: "open",
    accentColor: "#C24712",
    organizerName: "Sisters Flowers",
    citySlug: "danang",
    venueName: "SALA Apartment",
    venueAddress: "16 Lý Nhật Quang, Sơn Trà, Đà Nẵng",
    venueAddressConfirmed: true,
    mapsUrl: MAPS_URL,
    coverImage: BANNER_WORKSHOP,
    coverAlt: L(
      "Christmas in Bloom — decorate your tree with Sisters Flowers × SALA",
      "Christmas in Bloom — trang trí cây thông cùng Sisters Flowers × SALA",
      "Christmas in Bloom — Sisters Flowers × SALA",
      "Christmas in Bloom — Sisters Flowers × SALA",
    ),
    title: L(
      "Christmas in Bloom 2026",
      "Christmas in Bloom 2026",
      "Christmas in Bloom 2026",
      "Christmas in Bloom 2026",
    ),
    excerpt: L(
      "Decorate an 80–90 cm potted Christmas tree with Sisters Flowers at the SALA Apartment café, Da Nang — 5 & 6 Dec, 14:00–17:00.",
      "Trang trí cây thông 80–90 cm trong chậu cùng Sisters Flowers tại quán café SALA Apartment, Đà Nẵng — 5 & 6/12, 14:00–17:00.",
      "Украсьте ёлку 80–90 см в горшке с Sisters Flowers в кафе SALA Apartment, Дананг — 5 и 6 декабря, 14:00–17:00.",
      "Sisters Flowers와 함께 SALA Apartment 카페에서 화분 트리(80–90cm)를 장식하세요 — 12/5·6, 14:00–17:00.",
    ),
    description: L(
      "A calm afternoon at SALA’s café: style your own mini Christmas tree with florist help, string lights and decorations, then take it home. Soft drink and a small snack are included with your package. Sisters Flowers hosts; SALA welcomes you in their space. Small group — about 20 guests per afternoon.",
      "Buổi chiều nhẹ tại café SALA: tự trang trí cây thông nhỏ với florist, đèn và phụ kiện, rồi mang về nhà. Gói gồm đồ uống nhẹ và bánh nhỏ. Sisters Flowers tổ chức; SALA mở không gian. Nhóm nhỏ — khoảng 20 khách mỗi buổi.",
      "Спокойный день в кафе SALA: украсьте мини-ёлку с флористом и заберите домой. Напиток и лёгкий snack в пакете. Небольшая группа.",
      "SALA 카페에서 플로리스트와 함께 미니 트리를 꾸미고 가져갑니다. 패키지에 음료·간단 스낵 포함. 소규모 그룹.",
    ),
    program: L(
      "14:00 Welcome at the café — drink & settle in\n14:15 Short hello — Sisters Flowers & SALA\n14:25 Demo, then decorate your tree with florist help\n15:40 Photos of your finished tree\n15:50 Pack to take home\n17:00 Done\n\nAbout three hours, unhurried. We meet at SALA Apartment’s café — 16 Lý Nhật Quang, Sơn Trà, Đà Nẵng (map link near the top of this page).",
      "14:00 Chào đón tại café — nhận đồ uống, ổn định chỗ\n14:15 Chào ngắn — Sisters Flowers & SALA\n14:25 Demo, rồi trang trí cây với florist\n15:40 Chụp ảnh cây hoàn thiện\n15:50 Đóng gói mang về\n17:00 Kết thúc\n\nKhoảng ba giờ, nhịp nhẹ. Gặp nhau tại café SALA Apartment — 16 Lý Nhật Quang, Sơn Trà, Đà Nẵng (link bản đồ ở phần đầu trang).",
      "14:00 Встреча в кафе\n14:15 Короткое intro\n14:25 Декор с флористом\n15:40 Фото\n15:50 Упаковка\n17:00 Конец\n\nОколо трёх часов, кафе SALA — 16 Lý Nhật Quang, Sơn Trà, Đà Nẵng.",
      "14:00 카페 환영\n14:15 짧은 인사\n14:25 플로리스트와 장식\n15:40 사진\n15:50 포장\n17:00 종료\n\n약 3시간, SALA 카페 — 16 Lý Nhật Quang, Sơn Trà, Đà Nẵng.",
    ),
    whatYouGet: L(
      "• Mini Christmas tree in a pot (~80–90 cm) — yours to take home\n• String lights on the tree — stay with your tree\n• A set of decorations to style your way (leftover pieces stay for the next guests)\n• Florist help at your table\n• Soft drink + small snack with your package\n• A nice spot to photograph your finished tree\n• We help you pack the tree to go, with a short care tip\n• Sisters Flowers certificate at the end of the afternoon",
      "• Cây thông mini trong chậu (~80–90 cm) — mang về nhà\n• Dây đèn trên cây — đi cùng cây của bạn\n• Bộ phụ kiện để tự trang trí (phần còn lại để cho khách sau)\n• Florist hỗ trợ tại bàn\n• Đồ uống nhẹ + bánh nhỏ theo gói\n• Góc đẹp để chụp cây hoàn thiện\n• Hỗ trợ đóng gói mang về và tip chăm sóc ngắn\n• Chứng nhận Sisters Flowers khi kết thúc buổi chiều",
      "• Мини-ёлка в горшке (~80–90 см) — с собой\n• Гирлянда остаётся на вашей ёлке\n• Набор украшений\n• Флорист за столом\n• Напиток + лёгкий snack\n• Место для фото\n• Помощь с упаковкой\n• Сертификат Sisters Flowers в конце",
      "• 화분 미니 트리(~80–90cm) — 가져가기\n• 트리 조명 포함\n• 장식 세트\n• 테이블 플로리스트 도움\n• 패키지 음료·스낵\n• 사진 스팟·포장 도움\n• 오후 마무리 시 Sisters Flowers 수료증",
    ),
    terms: L(
      "Choose a date (5 or 6 Dec) and a package above, then fill the form.\n\nOne package = one tree kit (unless you pick Two Trees). Guests in your group count toward the afternoon’s small capacity.",
      "Chọn ngày (5 hoặc 6/12) và gói ở trên, rồi điền form.\n\nMỗi gói = một bộ cây (trừ khi chọn Hai cây). Số người trong nhóm tính vào sức chứa buổi chiều.",
      "Выберите дату и пакет, затем форму.\n\nОдин пакет = один набор ёлки (кроме Two Trees).",
      "날짜와 패키지를 고른 뒤 폼을 작성하세요.\n\n패키지 1개 = 트리 키트 1개(Two Trees 제외).",
    ),
    cancelPolicy: L(
      "Your place is confirmed once payment goes through. Need to change or cancel? Message the Da Nang studio as early as you can — we’ll find a fair option with you. Use the buttons below (Zalo, WhatsApp, Messenger, phone).",
      "Thanh toán xong là chỗ được giữ. Cần đổi lịch hoặc hủy? Nhắn studio Đà Nẵng sớm giúp chúng tôi — sẽ trao đổi phương án hợp lý. Dùng các nút bên dưới (Zalo, WhatsApp, Messenger, gọi điện).",
      "Место после оплаты. Перенос/отмена — напишите студии в Дананге пораньше (кнопки ниже).",
      "결제 후 좌석 확정. 변경·취소는 아래 버튼으로 다낭 스튜디오에 일찍 알려 주세요.",
    ),
    paymentNotes: L(
      "Pay on this site (VietQR bank transfer when available). After you tap continue, you have a short window to finish payment so your seats stay reserved. Questions? Call or Zalo the Da Nang studio — numbers are on sistersflowers.vn.",
      "Thanh toán trên trang này (chuyển khoản VietQR khi có). Sau khi bấm tiếp tục, hãy hoàn tất thanh toán trong thời gian giữ chỗ. Cần hỏi? Gọi / Zalo studio Đà Nẵng — số trên sistersflowers.vn.",
      "Оплата на сайте (VietQR). После «продолжить» завершите оплату, чтобы места сохранились.",
      "사이트에서 결제(VietQR). 계속 후 짧은 시간 안에 결제를 마쳐 주세요.",
    ),
    afterNotes: L(
      "We’ll post a few photos from the afternoon here after the event. If you share yours, tag us — we’d love to see them:\n\n• Instagram: @sistersflowers.vn and @sala.apartment.danang\n• Facebook: Sisters Flowers Da Nang + SALA Apartment Da Nang\n• TikTok: @sisterflowerdanang",
      "Sau buổi workshop chúng tôi sẽ đăng vài ảnh tại đây. Nếu bạn chia sẻ, gắn tag giúp chúng tôi:\n\n• Instagram: @sistersflowers.vn và @sala.apartment.danang\n• Facebook: Sisters Flowers Đà Nẵng + SALA Apartment Đà Nẵng\n• TikTok: @sisterflowerdanang",
      "После события здесь появятся фото. Отмечайте:\n\n• Instagram: @sistersflowers.vn и @sala.apartment.danang\n• Facebook: Sisters Flowers Da Nang + SALA Apartment\n• TikTok: @sisterflowerdanang",
      "행사 후 사진을 여기에 올립니다. 공유 시 태그해 주세요:\n\n• Instagram: @sistersflowers.vn, @sala.apartment.danang\n• Facebook: Sisters Flowers Da Nang + SALA Apartment\n• TikTok: @sisterflowerdanang",
    ),
    certificateEnabled: true,
    certificateName: L(
      "Certificate of Creative Experience",
      "Chứng nhận trải nghiệm sáng tạo",
      "Сертификат творческого опыта",
      "크리에이티브 체험 수료증",
    ),
    certificateDesc: L(
      "At the end of the afternoon we hand you a Sisters Flowers keepsake certificate — with your name, this workshop, and the date.",
      "Cuối buổi chiều chúng tôi trao chứng nhận lưu niệm Sisters Flowers — ghi tên bạn, tên workshop và ngày.",
      "В конце дня вручаем памятный сертификат Sisters Flowers — с вашим именем, названием и датой.",
      "오후가 끝날 때 Sisters Flowers 기념 수료증을 드립니다 — 이름, 워크숍명, 날짜를 적어 드려요.",
    ),
    pendingFlags: {
      venueAddress: false,
      couplePrice: false,
      familyPrice: false,
      twoTreesPrice: false,
    },
    sortOrder: 10,
    publishedAt: new Date(),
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
      extrasNote: L(
        "Extra adult on a kit +100.000 VND · Extra child +50.000 VND.",
        "Thêm người lớn cùng gói +100.000 VND · Thêm trẻ +50.000 VND.",
        "Доп. взрослый +100.000 · ребёнок +50.000.",
        "추가 성인 +100.000 · 어린이 +50.000.",
      ),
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
    {
      slug: "family",
      name: L("Family", "Gia đình", "Семья", "가족"),
      description: L(
        "2 adults + 2 children · 1 shared tree · 4 drinks · snack",
        "2 người lớn + 2 trẻ · 1 cây chung · 4 đồ uống · snack",
        "2 взрослых + 2 детей · 1 ёлка · 4 напитка · snack",
        "성인 2 + 어린이 2 · 트리 1 · 음료 4 · 스낵",
      ),
      priceVnd: 1_200_000,
      priceConfirmed: true,
      adultsDefault: 2,
      childrenDefault: 2,
      treesIncluded: 1,
      drinksIncluded: 4,
      snacksIncluded: 4,
      certificatesCount: 4,
      childAgeMax: null,
      extrasNote: L("", "", "", ""),
      active: true,
      sortOrder: 2,
    },
    {
      slug: "two-trees",
      name: L("Two Trees", "Hai cây", "Две ёлки", "트리 2그루"),
      description: L(
        "2 adults · 2 trees · 2 drinks · snack",
        "2 người lớn · 2 cây · 2 đồ uống · snack",
        "2 взрослых · 2 ёлки · 2 напитка · snack",
        "성인 2 · 트리 2 · 음료 2 · 스낵",
      ),
      priceVnd: 2_000_000,
      priceConfirmed: true,
      adultsDefault: 2,
      childrenDefault: 0,
      treesIncluded: 2,
      drinksIncluded: 2,
      snacksIncluded: 2,
      certificatesCount: 2,
      extrasNote: L("", "", "", ""),
      active: true,
      sortOrder: 3,
    },
  ];

  const sessions = [
    {
      sessionDate: new Date("2026-12-05T12:00:00.000Z"),
      startTime: "14:00",
      capacity: 20,
      sortOrder: 0,
      label: L(
        "Saturday 5 Dec · 14:00–17:00",
        "Thứ Bảy 5/12 · 14:00–17:00",
        "Суббота 5.12 · 14:00–17:00",
        "12/5(토) · 14:00–17:00",
      ),
    },
    {
      sessionDate: new Date("2026-12-06T12:00:00.000Z"),
      startTime: "14:00",
      capacity: 20,
      sortOrder: 1,
      label: L(
        "Sunday 6 Dec · 14:00–17:00",
        "Chủ Nhật 6/12 · 14:00–17:00",
        "Воскресенье 6.12 · 14:00–17:00",
        "12/6(일) · 14:00–17:00",
      ),
    },
  ];

  const media = [
    {
      kind: "image",
      url: BANNER_WORKSHOP,
      alt: L(
        "Christmas in Bloom — workshop side of the booklet (page 1)",
        "Christmas in Bloom — mặt booklet workshop (trang 1)",
        "Сторона воркшопа (стр. 1)",
        "워크숍 북클릿 면 (1쪽)",
      ),
      sortOrder: 0,
    },
    {
      kind: "image",
      url: BANNER_STUDIO,
      alt: L(
        "Sisters Flowers Da Nang — shared city promo (page 2)",
        "Sisters Flowers Đà Nẵng — promo studio dùng chung (trang 2)",
        "Промо Дананга (стр. 2)",
        "다낭 스튜디오 프로모 (2쪽)",
      ),
      sortOrder: 1,
    },
    {
      kind: "booklet",
      url: BANNER_WORKSHOP_PDF,
      alt: L("Workshop booklet PDF", "PDF booklet workshop", "PDF воркшопа", "워크숍 PDF"),
      sortOrder: 2,
    },
    {
      kind: "booklet",
      url: BANNER_STUDIO_PDF,
      alt: L("Da Nang studio booklet PDF", "PDF booklet Đà Nẵng", "PDF Дананга", "다낭 PDF"),
      sortOrder: 3,
    },
    {
      kind: "certificate",
      url: CERTIFICATE_IMG,
      alt: L(
        "Sisters Flowers workshop certificate (blank template)",
        "Chứng nhận workshop Sisters Flowers (mẫu trống)",
        "Сертификат Sisters Flowers",
        "Sisters Flowers 수료증 양식",
      ),
      sortOrder: 4,
    },
    {
      kind: "certificate",
      url: CERTIFICATE_PDF,
      alt: L(
        "Certificate PDF (print blank, fill after the workshop)",
        "PDF chứng nhận (in mẫu trống, điền sau workshop)",
        "PDF сертификата",
        "수료증 PDF",
      ),
      sortOrder: 5,
    },
  ];

  const existing = await prisma.workshop.findUnique({
    where: { slug: SLUG },
    include: { sessions: true, packages: true, media: true, partners: true },
  });

  if (!existing) {
    const workshop = await prisma.workshop.create({
      data: {
        ...data,
        partners: {
          create: [
            {
              name: "SALA Apartment",
              url: "https://salaapartment.com/",
              logoUrl: "",
              sortOrder: 0,
            },
          ],
        },
        sessions: { create: sessions },
        packages: { create: packages },
        media: { create: media },
      },
    });
    console.log(`Created workshop ${SLUG} → ${workshop.id}`);
    return;
  }

  await prisma.workshop.update({
    where: { id: existing.id },
    data,
  });

  if (!existing.partners.length) {
    await prisma.workshopPartner.create({
      data: {
        workshopId: existing.id,
        name: "SALA Apartment",
        url: "https://salaapartment.com/",
        sortOrder: 0,
      },
    });
  } else {
    const partner = existing.partners[0];
    if (partner) {
      await prisma.workshopPartner.update({
        where: { id: partner.id },
        data: { name: "SALA Apartment", url: "https://salaapartment.com/" },
      });
    }
  }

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

  for (const obsolete of ["family-1-child", "family-2-children", "extra-tree"]) {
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

  console.log(`Updated workshop ${SLUG} → ${existing.id}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
