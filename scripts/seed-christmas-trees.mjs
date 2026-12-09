/**
 * Idempotent: Christmas occasion + decorated pine tree product (S/M/L).
 *
 *   node scripts/seed-christmas-trees.mjs
 *
 * Needs a real DATABASE_URL / DIRECT_URL (Postgres). Images live under
 * public/catalog/christmas-trees/ (WebP + JPEG).
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SLUG = "decorated-christmas-tree";
const SKU = "SF-XMAS-TREE";
const IMAGE = "/catalog/christmas-trees/01.webp";
const IMAGE_FALLBACK = "/catalog/christmas-trees/01.jpg";

async function main() {
  const category = await prisma.category.upsert({
    where: { slug: "christmas" },
    update: {
      nameEn: "Christmas",
      nameVi: "Giáng sinh",
      sortOrder: 0,
      active: true,
    },
    create: {
      slug: "christmas",
      nameEn: "Christmas",
      nameVi: "Giáng sinh",
      sortOrder: 0,
      active: true,
    },
  });

  const product = await prisma.product.upsert({
    where: { slug: SLUG },
    update: {
      sku: SKU,
      price: 900_000,
      priceSm: 900_000,
      priceMd: 1_500_000,
      priceLg: 3_000_000,
      image: IMAGE,
      imageFallback: IMAGE_FALLBACK,
      productType: "christmas-tree",
      sourceKey: "seed:decorated-christmas-tree",
      accent: "citrus",
      nameEn: "Decorated Christmas pine tree",
      nameVi: "Cây thông Noel trang trí sẵn",
      nameRu: "Украшенная рождественская ель",
      nameKo: "장식된 크리스마스 트리",
      nameZh: "装饰圣诞松树",
      tagEn: "Christmas · pine tree",
      tagVi: "Giáng sinh · cây thông",
      tagRu: "Рождество · ель",
      tagKo: "크리스마스 · 소나무",
      tagZh: "圣诞 · 松树",
      blurbEn:
        "Real pine Christmas tree, hand-decorated in our studio — dried orange, cinnamon, baubles and ribbon. Price includes decorations. Small, Medium or Large for home, hotel or office in Da Nang & Da Lat.",
      blurbVi:
        "Cây thông Noel thật, trang trí tay tại studio — cam sấy, quế, châu và nơ. Giá đã gồm đồ trang trí. Small, Medium hoặc Large — nhà, khách sạn hoặc văn phòng tại Đà Nẵng & Đà Lạt.",
      blurbRu:
        "Настоящая ель, украшенная в студии — сушёный апельсин, корица, шары и лента. Цена уже с декором. Small, Medium или Large — дом, отель или офис в Дананге и Далате.",
      blurbKo:
        "스튜디오에서 손으로 장식한 진짜 소나무 크리스마스 트리 — 건조 오렌지, 시나몬, 오너먼트와 리본. 가격에 장식 포함. Small·Medium·Large — 다낭·다랏 집·호텔·사무실용.",
      blurbZh:
        "工作室手工装饰的真松圣诞树 — 干橙片、肉桂、挂饰与丝带。价格含装饰。Small / Medium / Large — 岘港与大叻家居、酒店或办公室。",
      storyEn:
        "We dress each tree in Sisters Flowers style: natural dried fruit and cinnamon for scent, soft lights or baubles for sparkle, and a wrapped base ready to gift. Choose Small for a table or desk, Medium for a living room corner, Large when you want a full festive presence. Delivery and studio pickup in Da Nang and Da Lat — order for Christmas, year-end parties, or a bright holiday corner before Tết.",
      storyVi:
        "Mỗi cây được trang trí theo phong cách Sisters Flowers: cam sấy và quế thơm, châu hoặc đèn nhẹ, đế gói sẵn để tặng. Small cho bàn / bàn làm việc, Medium góc phòng khách, Large khi muốn cây nổi bật. Giao hàng hoặc nhận tại studio Đà Nẵng & Đà Lạt — cho Giáng sinh, tiệc cuối năm, hoặc góc lễ hội trước Tết.",
      storyRu:
        "Каждую ёлку оформляем в стиле Sisters Flowers: сушёные фрукты и корица, шары или мягкий свет, база уже подарочная. Small — стол, Medium — гостиная, Large — заметный акцент. Доставка и самовывоз в Дананге и Далате — к Рождеству, корпоративам и праздничному уголку перед Тет.",
      storyKo:
        "Sisters Flowers 스타일로 트리를 꾸밉니다. 건조 과일과 시나몬 향, 오너먼트나 은은한 조명, 선물용으로 감싼 받침. Small은 테이블·책상, Medium은 거실, Large는 존재감 있는 트리. 다낭·다랏 배송/픽업 — 크리스마스, 연말 모임, 설(Tết) 전 홀리데이 코너용.",
      storyZh:
        "每棵树按 Sisters Flowers 风格装点：干果与肉桂香气、挂饰或柔和灯饰、礼品感底座。Small 适合桌面，Medium 适合客厅一角，Large 更有节日气场。岘港与大叻可配送或到店自取 — 适合圣诞、年终聚会，或春节前的节日角落。",
      seoTitleEn:
        "Decorated Christmas pine tree Da Nang & Da Lat | Sisters Flowers",
      seoTitleVi:
        "Cây thông Noel trang trí sẵn Đà Nẵng & Đà Lạt | Sisters Flowers",
      seoTitleRu:
        "Украшенная рождественская ель Дананг и Далат | Sisters Flowers",
      seoTitleKo:
        "장식 크리스마스 트리 다낭·다랏 | Sisters Flowers",
      seoTitleZh: "装饰圣诞松树 岘港与大叻 | Sisters Flowers",
      seoDescriptionEn:
        "Buy a real decorated Christmas pine tree — Small 900k, Medium 1.5M, Large 3M VND. Decorations included. Delivery or pickup Sisters Flowers Da Nang & Da Lat.",
      seoDescriptionVi:
        "Mua cây thông Noel trang trí sẵn — Small 900k, Medium 1.5M, Large 3M. Đã gồm đồ trang trí. Giao hoặc nhận tại Sisters Flowers Đà Nẵng & Đà Lạt.",
      seoDescriptionRu:
        "Настоящая украшенная ель — Small 900 тыс., Medium 1.5 млн, Large 3 млн VND. Декор включён. Доставка или самовывоз Sisters Flowers Дананг и Далат.",
      seoDescriptionKo:
        "장식 포함 크리스마스 트리 — Small 90만, Medium 150만, Large 300만 VND. 다낭·다랏 Sisters Flowers 배송/픽업.",
      seoDescriptionZh:
        "装饰圣诞松树 — Small 90万、Medium 150万、Large 300万越南盾，含装饰。岘港与大叻 Sisters Flowers 配送或自取。",
      imageAltEn:
        "Hand-decorated Christmas pine tree with dried orange, cinnamon and red ribbon",
      imageAltVi:
        "Cây thông Noel trang trí tay với cam sấy, quế và nơ đỏ",
      imageAltRu:
        "Украшенная ель с сушёным апельсином, корицей и красной лентой",
      imageAltKo:
        "건조 오렌지·시나몬·빨간 리본으로 장식된 크리스마스 트리",
      imageAltZh: "干橙片、肉桂与红丝带装饰的圣诞松树",
      contentSource: "manual",
      contentLocked: true,
      aiStatus: "skipped",
      published: true,
      googleShopping: true,
      sortOrder: 5,
    },
    create: {
      slug: SLUG,
      sku: SKU,
      price: 900_000,
      priceSm: 900_000,
      priceMd: 1_500_000,
      priceLg: 3_000_000,
      image: IMAGE,
      imageFallback: IMAGE_FALLBACK,
      productType: "christmas-tree",
      sourceKey: "seed:decorated-christmas-tree",
      accent: "citrus",
      nameEn: "Decorated Christmas pine tree",
      nameVi: "Cây thông Noel trang trí sẵn",
      nameRu: "Украшенная рождественская ель",
      nameKo: "장식된 크리스마스 트리",
      nameZh: "装饰圣诞松树",
      tagEn: "Christmas · pine tree",
      tagVi: "Giáng sinh · cây thông",
      tagRu: "Рождество · ель",
      tagKo: "크리스마스 · 소나무",
      tagZh: "圣诞 · 松树",
      blurbEn:
        "Real pine Christmas tree, hand-decorated in our studio — dried orange, cinnamon, baubles and ribbon. Price includes decorations. Small, Medium or Large for home, hotel or office in Da Nang & Da Lat.",
      blurbVi:
        "Cây thông Noel thật, trang trí tay tại studio — cam sấy, quế, châu và nơ. Giá đã gồm đồ trang trí. Small, Medium hoặc Large — nhà, khách sạn hoặc văn phòng tại Đà Nẵng & Đà Lạt.",
      blurbRu:
        "Настоящая ель, украшенная в студии — сушёный апельсин, корица, шары и лента. Цена уже с декором. Small, Medium или Large — дом, отель или офис в Дананге и Далате.",
      blurbKo:
        "스튜디오에서 손으로 장식한 진짜 소나무 크리스마스 트리 — 건조 오렌지, 시나몬, 오너먼트와 리본. 가격에 장식 포함. Small·Medium·Large — 다낭·다랏 집·호텔·사무실용.",
      blurbZh:
        "工作室手工装饰的真松圣诞树 — 干橙片、肉桂、挂饰与丝带。价格含装饰。Small / Medium / Large — 岘港与大叻家居、酒店或办公室。",
      storyEn:
        "We dress each tree in Sisters Flowers style: natural dried fruit and cinnamon for scent, soft lights or baubles for sparkle, and a wrapped base ready to gift. Choose Small for a table or desk, Medium for a living room corner, Large when you want a full festive presence. Delivery and studio pickup in Da Nang and Da Lat — order for Christmas, year-end parties, or a bright holiday corner before Tết.",
      storyVi:
        "Mỗi cây được trang trí theo phong cách Sisters Flowers: cam sấy và quế thơm, châu hoặc đèn nhẹ, đế gói sẵn để tặng. Small cho bàn / bàn làm việc, Medium góc phòng khách, Large khi muốn cây nổi bật. Giao hàng hoặc nhận tại studio Đà Nẵng & Đà Lạt — cho Giáng sinh, tiệc cuối năm, hoặc góc lễ hội trước Tết.",
      storyRu:
        "Каждую ёлку оформляем в стиле Sisters Flowers: сушёные фрукты и корица, шары или мягкий свет, база уже подарочная. Small — стол, Medium — гостиная, Large — заметный акцент. Доставка и самовывоз в Дананге и Далате — к Рождеству, корпоративам и праздничному уголку перед Тет.",
      storyKo:
        "Sisters Flowers 스타일로 트리를 꾸밉니다. 건조 과일과 시나몬 향, 오너먼트나 은은한 조명, 선물용으로 감싼 받침. Small은 테이블·책상, Medium은 거실, Large는 존재감 있는 트리. 다낭·다랏 배송/픽업 — 크리스마스, 연말 모임, 설(Tết) 전 홀리데이 코너용.",
      storyZh:
        "每棵树按 Sisters Flowers 风格装点：干果与肉桂香气、挂饰或柔和灯饰、礼品感底座。Small 适合桌面，Medium 适合客厅一角，Large 更有节日气场。岘港与大叻可配送或到店自取 — 适合圣诞、年终聚会，或春节前的节日角落。",
      seoTitleEn:
        "Decorated Christmas pine tree Da Nang & Da Lat | Sisters Flowers",
      seoTitleVi:
        "Cây thông Noel trang trí sẵn Đà Nẵng & Đà Lạt | Sisters Flowers",
      seoTitleRu:
        "Украшенная рождественская ель Дананг и Далат | Sisters Flowers",
      seoTitleKo:
        "장식 크리스마스 트리 다낭·다랏 | Sisters Flowers",
      seoTitleZh: "装饰圣诞松树 岘港与大叻 | Sisters Flowers",
      seoDescriptionEn:
        "Buy a real decorated Christmas pine tree — Small 900k, Medium 1.5M, Large 3M VND. Decorations included. Delivery or pickup Sisters Flowers Da Nang & Da Lat.",
      seoDescriptionVi:
        "Mua cây thông Noel trang trí sẵn — Small 900k, Medium 1.5M, Large 3M. Đã gồm đồ trang trí. Giao hoặc nhận tại Sisters Flowers Đà Nẵng & Đà Lạt.",
      seoDescriptionRu:
        "Настоящая украшенная ель — Small 900 тыс., Medium 1.5 млн, Large 3 млн VND. Декор включён. Доставка или самовывоз Sisters Flowers Дананг и Далат.",
      seoDescriptionKo:
        "장식 포함 크리스마스 트리 — Small 90만, Medium 150만, Large 300만 VND. 다낭·다랏 Sisters Flowers 배송/픽업.",
      seoDescriptionZh:
        "装饰圣诞松树 — Small 90万、Medium 150万、Large 300万越南盾，含装饰。岘港与大叻 Sisters Flowers 配送或自取。",
      imageAltEn:
        "Hand-decorated Christmas pine tree with dried orange, cinnamon and red ribbon",
      imageAltVi:
        "Cây thông Noel trang trí tay với cam sấy, quế và nơ đỏ",
      imageAltRu:
        "Украшенная ель с сушёным апельсином, корицей и красной лентой",
      imageAltKo:
        "건조 오렌지·시나몬·빨간 리본으로 장식된 크리스마스 트리",
      imageAltZh: "干橙片、肉桂与红丝带装饰的圣诞松树",
      contentSource: "manual",
      contentLocked: true,
      aiStatus: "skipped",
      published: true,
      googleShopping: true,
      sortOrder: 5,
    },
  });

  await prisma.productCategory.upsert({
    where: {
      productId_categoryId: {
        productId: product.id,
        categoryId: category.id,
      },
    },
    update: {},
    create: {
      productId: product.id,
      categoryId: category.id,
    },
  });

  const cities = await prisma.city.findMany({
    where: { slug: { in: ["danang", "dalat"] } },
    select: { id: true, slug: true },
  });
  for (const city of cities) {
    await prisma.productCityAvailability.upsert({
      where: {
        productId_cityId: { productId: product.id, cityId: city.id },
      },
      update: {
        available: true,
        priceSm: 900_000,
        priceMd: 1_500_000,
        priceLg: 3_000_000,
      },
      create: {
        productId: product.id,
        cityId: city.id,
        available: true,
        priceSm: 900_000,
        priceMd: 1_500_000,
        priceLg: 3_000_000,
      },
    });
  }

  console.log("OK", {
    productId: product.id,
    slug: SLUG,
    category: category.slug,
    cities: cities.map((c) => c.slug),
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
