/** Studio product kinds from Sisters (Thu Tinh) — not occasion chips. */
export const PRODUCT_TYPES = [
  {
    slug: "bouquet",
    nameEn: "Bouquet",
    nameVi: "Bó hoa",
    nameRu: "Букет",
    nameKo: "꽃다발",
    nameZh: "花束",
    tagEn: "Wrapped bouquet",
    tagVi: "Bó hoa",
    tagRu: "Букет в упаковке",
    tagKo: "포장 꽃다발",
    tagZh: "包装花束",
    sortOrder: 1,
  },
  {
    slug: "flower-basket",
    nameEn: "Flower basket",
    nameVi: "Giỏ hoa",
    nameRu: "Корзина цветов",
    nameKo: "꽃바구니",
    nameZh: "花篮",
    tagEn: "Flower basket",
    tagVi: "Giỏ hoa",
    tagRu: "Корзина цветов",
    tagKo: "꽃바구니",
    tagZh: "花篮",
    sortOrder: 2,
  },
  {
    slug: "stand-tray",
    nameEn: "Stand / tray",
    nameVi: "Kệ, lẵng hoa",
    nameRu: "Стенд / поднос",
    nameKo: "스탠드 / 트레이",
    nameZh: "花架 / 托盘",
    tagEn: "Flower stand",
    tagVi: "Kệ, lẵng hoa",
    tagRu: "Цветочный стенд",
    tagKo: "꽃 스탠드",
    tagZh: "花架",
    sortOrder: 3,
  },
  {
    slug: "stand-congrats",
    nameEn: "Congratulatory stand",
    nameVi: "Kệ hoa chúc mừng",
    nameRu: "Поздравительный стенд",
    nameKo: "축하 스탠드",
    nameZh: "祝贺花架",
    tagEn: "Congratulatory stand",
    tagVi: "Kệ hoa chúc mừng",
    tagRu: "Поздравительный стенд",
    tagKo: "축하 스탠드",
    tagZh: "祝贺花架",
    sortOrder: 4,
  },
  {
    slug: "stand-funeral",
    nameEn: "Condolence stand",
    nameVi: "Kệ hoa viếng",
    nameRu: "Траурный стенд",
    nameKo: "근조 스탠드",
    nameZh: "吊唁花架",
    tagEn: "Condolence stand",
    tagVi: "Kệ hoa viếng",
    tagRu: "Траурный стенд",
    tagKo: "근조 스탠드",
    tagZh: "吊唁花架",
    sortOrder: 5,
  },
  {
    slug: "christmas-tree",
    nameEn: "Christmas tree",
    nameVi: "Cây thông Noel",
    nameRu: "Рождественская ель",
    nameKo: "크리스마스 트리",
    nameZh: "圣诞树",
    tagEn: "Decorated pine tree",
    tagVi: "Cây thông trang trí",
    tagRu: "Украшенная ель",
    tagKo: "장식 트리",
    tagZh: "装饰松树",
    sortOrder: 6,
  },
] as const;

export type ProductTypeSlug = (typeof PRODUCT_TYPES)[number]["slug"];

export function isProductTypeSlug(value: string): value is ProductTypeSlug {
  return PRODUCT_TYPES.some((t) => t.slug === value);
}

export function getProductType(slug: string) {
  return PRODUCT_TYPES.find((t) => t.slug === slug) ?? PRODUCT_TYPES[0];
}
