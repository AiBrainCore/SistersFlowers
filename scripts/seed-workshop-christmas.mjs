/**
 * Idempotent draft seed: Christmas in Bloom 2026
 * Run: node --import tsx scripts/seed-workshop-christmas.mjs
 * Or via prisma seed hook.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SLUG = "christmas-in-bloom-2026";

function L(en, vi, ru = "", ko = "") {
  return { en, vi, ru, ko };
}

async function main() {
  const existing = await prisma.workshop.findUnique({ where: { slug: SLUG } });
  if (existing) {
    console.log(`Workshop ${SLUG} already exists (${existing.id}) — skip create`);
    return;
  }

  const workshop = await prisma.workshop.create({
    data: {
      slug: SLUG,
      status: "draft",
      accentColor: "#C24712",
      organizerName: "Sisters Flowers",
      citySlug: "danang",
      venueName: "SALA Apartment",
      venueAddress: "",
      venueAddressConfirmed: false,
      mapsUrl: "",
      title: L(
        "Christmas in Bloom 2026",
        "Christmas in Bloom 2026",
        "Christmas in Bloom 2026",
        "Christmas in Bloom 2026",
      ),
      excerpt: L(
        "Decorate a potted Christmas tree with Sisters Flowers and SALA Apartment in Da Nang.",
        "Trang trí cây thông Giáng sinh trong chậu cùng Sisters Flowers và SALA Apartment tại Đà Nẵng.",
        "Украсьте рождественскую ёлку в горшке вместе с Sisters Flowers и SALA Apartment в Дананге.",
        "Sisters Flowers와 SALA Apartment와 함께 다낭에서 화분 크리스마스 트리를 장식하세요.",
      ),
      description: L(
        "A hands-on workshop: decorate an ~80–90 cm potted Christmas tree with florist guidance, festive lights, and light refreshments. Take your tree home.",
        "Workshop thực hành: trang trí cây thông ~80–90 cm trong chậu với florist, đèn trang trí và đồ uống nhẹ. Mang cây về nhà.",
        "Практический воркшоп: украсьте ёлку ~80–90 см в горшке с флористом, гирляндами и лёгкими закусками. Ёлку забираете с собой.",
        "실습 워크숍: 플로리스트와 함께 약 80–90cm 화분 트리를 장식하고, 조명과 간단한 다과를 즐긴 뒤 트리를 가져가세요.",
      ),
      program: L(
        "Welcome → tree styling with florist help → lights & décor (up to ~20 pieces; unused pieces stay with organizers) → light drink & snack → take-home tree.",
        "Chào đón → trang trí cùng florist → đèn & phụ kiện (khoảng 20 món; phần không dùng thuộc BTC) → đồ uống nhẹ → mang cây về.",
        "Встреча → оформление с флористом → гирлянды и декор (до ~20 шт.; неиспользованное остаётся организаторам) → напиток и закуска → ёлка с собой.",
        "환영 → 플로리스트와 장식 → 조명·데코(약 20개, 미사용분은 주최측) → 음료·간단 스낵 → 트리 가져가기.",
      ),
      whatYouGet: L(
        "Potted tree ~80–90 cm · festive lights · décor set · florist guidance · drink & snack per package · take-home tree.",
        "Cây trong chậu ~80–90 cm · đèn · bộ phụ kiện · florist · đồ uống/snack theo gói · mang cây về.",
        "Ёлка в горшке ~80–90 см · гирлянда · набор декора · флорист · напиток/закуска по пакету · ёлка с собой.",
        "화분 트리 약 80–90cm · 조명 · 데코 세트 · 플로리스트 안내 · 패키지별 음료·스낵 · 트리 가져가기.",
      ),
      terms: L(
        "Registration details and cancellation terms will be confirmed before public booking opens.",
        "Chi tiết đăng ký và điều kiện hủy sẽ được xác nhận trước khi mở đặt chỗ công khai.",
        "Условия регистрации и отмены будут подтверждены до открытия публичной записи.",
        "공개 예약 전에 등록 및 취소 조건이 확정됩니다.",
      ),
      cancelPolicy: L(
        "Cancellation policy — pending confirmation.",
        "Chính sách hủy — đang chờ xác nhận.",
        "Политика отмены — ожидает подтверждения.",
        "취소 정책 — 확인 대기 중.",
      ),
      paymentNotes: L(
        "Payment method follows Sisters Flowers checkout (VietQR when configured). Seat hold expires if unpaid.",
        "Thanh toán theo hệ thống Sisters Flowers (VietQR khi đã cấu hình). Giữ chỗ hết hạn nếu chưa thanh toán.",
        "Оплата через систему Sisters Flowers (VietQR при настройке). Бронь снимается без оплаты.",
        "Sisters Flowers 결제(설정 시 VietQR). 미결제 시 좌석 홀드 만료.",
      ),
      certificateEnabled: false,
      certificateName: L(
        "Sisters Flowers Creative Community Certificate",
        "Chứng nhận Sisters Flowers Creative Community",
        "Сертификат Sisters Flowers Creative Community",
        "Sisters Flowers Creative Community 수료증",
      ),
      certificateDesc: L(
        "A keepsake participation certificate — not a contest prize. Offer disabled until terms are confirmed.",
        "Chứng nhận kỷ niệm tham gia — không phải giải thưởng. Tạm tắt đến khi điều kiện được xác nhận.",
        "Памятный сертификат участия — не приз конкурса. Отключён до подтверждения условий.",
        "참가 기념 수료증이며 대회 상품이 아닙니다. 조건 확정 전까지 비활성.",
      ),
      pendingFlags: {
        venueAddress: true,
        sessionTimes: true,
        couplePrice: true,
        family1Price: true,
        family2Price: true,
        extraTreePrice: true,
        certificate: true,
        cancelPolicy: true,
      },
      sortOrder: 10,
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
      sessions: {
        create: [
          {
            sessionDate: new Date("2026-12-05T12:00:00.000Z"),
            startTime: null,
            capacity: 20,
            sortOrder: 0,
            label: L("Session 1", "Suất 1", "Сессия 1", "세션 1"),
          },
          {
            sessionDate: new Date("2026-12-06T12:00:00.000Z"),
            startTime: null,
            capacity: 20,
            sortOrder: 1,
            label: L("Session 2", "Suất 2", "Сессия 2", "세션 2"),
          },
        ],
      },
      packages: {
        create: [
          {
            slug: "individual",
            name: L("Individual", "Cá nhân", "Индивидуальный", "개인"),
            description: L(
              "1 person · 1 tree · drink & snack per confirmed package rules.",
              "1 người · 1 cây · đồ uống & snack theo gói đã xác nhận.",
              "1 человек · 1 ёлка · напиток и закуска по правилам пакета.",
              "1명 · 트리 1그루 · 확정된 패키지 기준 음료·스낵.",
            ),
            priceVnd: 999_999,
            priceConfirmed: true,
            adultsDefault: 1,
            childrenDefault: 0,
            treesIncluded: 1,
            drinksIncluded: 1,
            snacksIncluded: 1,
            certificatesCount: 0,
            sortOrder: 0,
          },
          {
            slug: "couple",
            name: L("Couple", "Cặp đôi", "Пара", "커플"),
            description: L(
              "2 adults · 1 shared tree. Price pending confirmation.",
              "2 người lớn · 1 cây chung. Giá đang chờ xác nhận.",
              "2 взрослых · 1 общая ёлка. Цена ожидает подтверждения.",
              "성인 2명 · 트리 1그루 공유. 가격 확인 대기.",
            ),
            priceVnd: null,
            priceConfirmed: false,
            adultsDefault: 2,
            childrenDefault: 0,
            treesIncluded: 1,
            drinksIncluded: 2,
            snacksIncluded: 2,
            certificatesCount: 0,
            sortOrder: 1,
          },
          {
            slug: "family-1-child",
            name: L(
              "Family · 1 child",
              "Gia đình · 1 trẻ",
              "Семья · 1 ребёнок",
              "가족 · 아이 1명",
            ),
            description: L(
              "2 adults + 1 child · 1 shared tree. Price & child age limit pending.",
              "2 người lớn + 1 trẻ · 1 cây chung. Giá & độ tuổi trẻ đang chờ xác nhận.",
              "2 взрослых + 1 ребёнок · 1 общая ёлка. Цена и возраст — ожидают подтверждения.",
              "성인 2 + 아이 1 · 트리 1그루 공유. 가격·나이 제한 확인 대기.",
            ),
            priceVnd: null,
            priceConfirmed: false,
            adultsDefault: 2,
            childrenDefault: 1,
            treesIncluded: 1,
            drinksIncluded: 3,
            snacksIncluded: 3,
            certificatesCount: 0,
            childAgeMax: null,
            sortOrder: 2,
          },
          {
            slug: "family-2-children",
            name: L(
              "Family · 2 children",
              "Gia đình · 2 trẻ",
              "Семья · 2 детей",
              "가족 · 아이 2명",
            ),
            description: L(
              "2 adults + 2 children · 1 shared tree. Price & child age limit pending.",
              "2 người lớn + 2 trẻ · 1 cây chung. Giá & độ tuổi trẻ đang chờ xác nhận.",
              "2 взрослых + 2 детей · 1 общая ёлка. Цена и возраст — ожидают подтверждения.",
              "성인 2 + 아이 2 · 트리 1그루 공유. 가격·나이 제한 확인 대기.",
            ),
            priceVnd: null,
            priceConfirmed: false,
            adultsDefault: 2,
            childrenDefault: 2,
            treesIncluded: 1,
            drinksIncluded: 4,
            snacksIncluded: 4,
            certificatesCount: 0,
            childAgeMax: null,
            sortOrder: 3,
          },
          {
            slug: "extra-tree",
            name: L(
              "Extra tree",
              "Thêm một cây",
              "Дополнительная ёлка",
              "추가 트리",
            ),
            description: L(
              "One additional tree add-on. Price pending confirmation.",
              "Thêm 1 cây. Giá đang chờ xác nhận.",
              "Дополнительная ёлка. Цена ожидает подтверждения.",
              "트리 1그루 추가. 가격 확인 대기.",
            ),
            priceVnd: null,
            priceConfirmed: false,
            adultsDefault: 0,
            childrenDefault: 0,
            treesIncluded: 1,
            drinksIncluded: 0,
            snacksIncluded: 0,
            certificatesCount: 0,
            sortOrder: 4,
          },
        ],
      },
    },
  });

  console.log(`Created draft workshop ${SLUG} → ${workshop.id}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
