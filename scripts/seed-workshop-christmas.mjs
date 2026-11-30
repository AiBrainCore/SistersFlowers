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

const BANNER_WORKSHOP = "/workshops/christmas-in-bloom-2026/banner-workshop.jpg";
const BANNER_STUDIO = "/workshops/christmas-in-bloom-2026/banner-studio.jpg";
const BANNER_WORKSHOP_PDF =
  "/workshops/christmas-in-bloom-2026/banner-workshop.pdf";
const BANNER_STUDIO_PDF = "/workshops/christmas-in-bloom-2026/banner-studio.pdf";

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
    venueAddress: "Đà Nẵng (exact room confirmed after booking)",
    venueAddressConfirmed: false,
    mapsUrl: "",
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
      "Create Celebrate · Take the magic home. Decorate an 80–90 cm potted Christmas tree with Sisters Flowers at SALA Apartment, Da Nang — 5 & 6 Dec · 14:00–17:00.",
      "Tự tay sáng tạo và mang Giáng Sinh về nhà. Trang trí cây thông 80–90 cm trong chậu cùng Sisters Flowers tại SALA Apartment, Đà Nẵng — 5 & 6/12 · 14:00–17:00.",
      "Создайте ёлку 80–90 см в горшке с Sisters Flowers в SALA Apartment, Дананг — 5 и 6 декабря · 14:00–17:00.",
      "Sisters Flowers와 SALA Apartment에서 화분 트리(80–90cm)를 장식하세요 — 12/5·6 · 14:00–17:00.",
    ),
    description: L(
      "Christmas in Bloom is a small premium tree-decorating workshop in Da Nang. With florist guidance you style one shared look of decorations and lights on an ~80–90 cm potted tree, enjoy a drink & snack, then take your tree home. Max 20 guests per session. Partners: Sisters Flowers (flowers & guidance) × SALA Apartment (venue).",
      "Christmas in Bloom là workshop Giáng Sinh quy mô nhỏ, mang tính premium tại Đà Nẵng. Với florist Sisters Flowers, bạn trang trí cây thông ~80–90 cm trong chậu (đèn + phụ kiện), dùng nước & bánh nhẹ, rồi mang cây về nhà. Tối đa 20 khách/buổi. Đối tác: Sisters Flowers × SALA Apartment.",
      "Небольшой премиальный воркшоп в Дананге: украсьте ёлку ~80–90 см в горшке с флористом Sisters Flowers в SALA Apartment, лёгкий напиток и угощение, ёлку забираете с собой. До 20 гостей за сеанс.",
      "다낭의 소규모 프리미엄 트리 장식 워크숍입니다. Sisters Flowers 플로리스트와 함께 약 80–90cm 화분 트리를 꾸미고, 음료·스낵을 즐긴 뒤 트리를 가져갑니다. 회당 최대 20명. SALA Apartment 협업.",
    ),
    program: L(
      "14:00 Welcome, drink & settle in\n14:15 Short intro — Sisters Flowers, SALA, safety\n14:25 Demo + start your tree with florist help\n15:10 Decorate — colour, ribbon, lights (up to ~20 pieces; unused return to organizers)\n15:40 Photos of your tree & group shot\n15:50 Pack & take-home tips\n17:00 Session ends\n\nDuration about 3 hours with a calm pace. Exact room at SALA is confirmed after you book.",
      "14:00 Chào đón, nhận đồ uống, ổn định chỗ\n14:15 Giới thiệu ngắn — Sisters Flowers, SALA, an toàn\n14:25 Demo + bắt đầu tạo cây với florist\n15:10 Trang trí — màu, nơ, đèn (tối đa ~20 món; món chưa dùng trả BTC)\n15:40 Chụp ảnh cây & ảnh nhóm\n15:50 Đóng gói, hướng dẫn mang về\n17:00 Kết thúc suất\n\nKhoảng 3 giờ, nhịp nhẹ. Phòng cụ thể tại SALA được xác nhận sau khi đăng ký.",
      "14:00 Встреча и напиток\n14:15 Короткое intro\n14:25 Демо + начало с флористом\n15:10 Декор и гирлянды\n15:40 Фото\n15:50 Упаковка\n17:00 Конец\n\nОколо 3 часов. Точная комната SALA — после брони.",
      "14:00 환영·음료\n14:15 짧은 소개\n14:25 데모 + 트리 시작\n15:10 장식·조명\n15:40 사진\n15:50 포장\n17:00 종료\n\n약 3시간. SALA 상세 공간은 예약 후 안내.",
    ),
    whatYouGet: L(
      "• Potted Christmas tree ~80–90 cm — take home\n• Festive lights (yours to keep)\n• Up to ~20 décor pieces to arrange (unused stay with organizers)\n• Florist guidance at your table\n• Soft drink + small snack per package\n• Photo corner\n• Care card & packing help\n\nWine may be available to buy separately if SALA offers it. Not a buffet or dinner.",
      "• Cây thông trong chậu ~80–90 cm — mang về\n• Dây đèn (tặng, mang về)\n• Tối đa ~20 món trang trí để tự sắp (món chưa dùng trả BTC)\n• Florist hướng dẫn tại bàn\n• Đồ uống không cồn + bánh nhỏ theo gói\n• Góc chụp ảnh\n• Thẻ chăm sóc & hỗ trợ đóng gói\n\nRượu vang (nếu SALA có) mua thêm. Không gồm buffet / bữa tối.",
      "• Ёлка ~80–90 см в горшке — с собой\n• Гирлянда в подарок\n• До ~20 украшений\n• Флорист за столом\n• Напиток + лёгкий snack по пакету\n• Фото-уголок\n• Упаковка\n\nНе банкет.",
      "• 화분 트리 약 80–90cm — 가져가기\n• 조명 증정\n• 데코 최대 약 20개\n• 플로리스트 안내\n• 패키지별 음료·스낵\n• 포토 코너·포장\n\n뷔페/저녁 불포함.",
    ),
    terms: L(
      "How to join\n1. Scan the booklet QR or open this page\n2. Pick a date (5 or 6 Dec) and a package\n3. Enter name & phone (email optional)\n4. Pay to confirm your seat — hold expires if unpaid\n5. Receive confirmation with session time & address notes\n\nSeats = adults + children (max 20 per session). One package = one tree kit unless you choose Two Trees.",
      "Cách tham gia\n1. Quét QR trên booklet / mở trang này\n2. Chọn ngày (5 hoặc 6/12) và gói\n3. Điền họ tên & điện thoại (email tùy chọn)\n4. Thanh toán để giữ chỗ — hết hạn nếu chưa trả\n5. Nhận xác nhận kèm giờ & địa điểm\n\nChỗ = người lớn + trẻ em (tối đa 20/buổi). Mỗi gói = 1 bộ cây trừ khi chọn Two Trees.",
      "Как записаться: QR → выбрать дату и пакет → оплатить. Места = взрослые + дети (макс. 20).",
      "참여: QR → 날짜·패키지 선택 → 결제. 좌석 = 성인+어린이 (회당 최대 20).",
    ),
    cancelPolicy: L(
      "Full payment confirms your seat. Cancellation / refund details are confirmed on your booking note and by studio message (Zalo / WhatsApp). Contact us as early as you can if plans change.",
      "Thanh toán đủ để xác nhận chỗ. Chi tiết hủy / hoàn tiền ghi trên xác nhận đơn và tin nhắn studio (Zalo / WhatsApp). Đổi lịch — báo sớm giúp chúng tôi.",
      "Полная оплата бронирует место. Отмена — по сообщению студии.",
      "전액 결제 시 좌석 확정. 취소는 스튜디오 안내를 따릅니다.",
    ),
    paymentNotes: L(
      "Pay via Sisters Flowers checkout (VietQR when enabled). Your hold lasts about 15 minutes while you pay. Questions: Da Nang studio phone / Zalo on sistersflowers.vn.",
      "Thanh toán qua hệ thống Sisters Flowers (VietQR khi bật). Giữ chỗ khoảng 15 phút khi thanh toán. Hỏi đáp: hotline Đà Nẵng / Zalo trên sistersflowers.vn.",
      "Оплата через Sisters Flowers (VietQR). Холд ~15 минут.",
      "Sisters Flowers 결제(VietQR). 홀드 약 15분.",
    ),
    afterNotes: L(
      "After the event we will add guest photos here. Tag Sisters Flowers & SALA if you share — thank you.",
      "Sau sự kiện chúng tôi sẽ đăng ảnh tại đây. Nếu chia sẻ, gắn Sisters Flowers & SALA — cảm ơn bạn.",
      "После события здесь появятся фото гостей.",
      "행사 후 사진이 이 자리에 올라갑니다.",
    ),
    certificateEnabled: false,
    certificateName: L("", "", "", ""),
    certificateDesc: L("", "", "", ""),
    pendingFlags: {
      venueAddress: true,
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
      priceVnd: 999_999,
      priceConfirmed: true,
      adultsDefault: 1,
      childrenDefault: 0,
      treesIncluded: 1,
      drinksIncluded: 1,
      snacksIncluded: 1,
      certificatesCount: 0,
      extrasNote: L(
        "Extra adult joining this kit +100.000 VND · Extra child +50.000 VND (drink/snack per extras rule).",
        "Thêm người lớn cùng gói +100.000 VND · Thêm trẻ +50.000 VND (đồ uống/snack theo quy định).",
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
      priceVnd: 1_099_999,
      priceConfirmed: true,
      adultsDefault: 2,
      childrenDefault: 0,
      treesIncluded: 1,
      drinksIncluded: 2,
      snacksIncluded: 2,
      certificatesCount: 0,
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
      priceVnd: 1_199_999,
      priceConfirmed: true,
      adultsDefault: 2,
      childrenDefault: 2,
      treesIncluded: 1,
      drinksIncluded: 4,
      snacksIncluded: 4,
      certificatesCount: 0,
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
      priceVnd: 1_999_998,
      priceConfirmed: true,
      adultsDefault: 2,
      childrenDefault: 0,
      treesIncluded: 2,
      drinksIncluded: 2,
      snacksIncluded: 2,
      certificatesCount: 0,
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
        "Banner — Christmas in Bloom workshop side",
        "Banner — mặt workshop Christmas in Bloom",
        "Баннер — сторона воркшопа",
        "배너 — 워크숍면",
      ),
      sortOrder: 0,
    },
    {
      kind: "image",
      url: BANNER_STUDIO,
      alt: L(
        "Banner — Sisters Flowers Da Nang studio side",
        "Banner — mặt Sisters Flowers Đà Nẵng",
        "Баннер — сторона студии",
        "배너 — 스튜디오면",
      ),
      sortOrder: 1,
    },
    {
      kind: "booklet",
      url: BANNER_WORKSHOP_PDF,
      alt: L(
        "Download workshop banner PDF",
        "Tải PDF banner workshop",
        "PDF баннера воркшопа",
        "워크숍 배너 PDF",
      ),
      sortOrder: 2,
    },
    {
      kind: "booklet",
      url: BANNER_STUDIO_PDF,
      alt: L(
        "Download studio banner PDF",
        "Tải PDF banner studio",
        "PDF баннера студии",
        "스튜디오 배너 PDF",
      ),
      sortOrder: 3,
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
              url: "",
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
        sortOrder: 0,
      },
    });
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

  // Deactivate obsolete package slugs from earlier seed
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

  // Replace banner/media set for this event (keep after-photos if any)
  const afterKeep = existing.media.filter((m) => m.kind === "after");
  await prisma.workshopMedia.deleteMany({
    where: {
      workshopId: existing.id,
      kind: { in: ["image", "booklet"] },
    },
  });
  await prisma.workshopMedia.createMany({
    data: media.map((m) => ({ ...m, workshopId: existing.id })),
  });
  void afterKeep;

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
