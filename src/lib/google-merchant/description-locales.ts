export type ExtraMerchantLocale = "ru" | "ko" | "zh";

type Tri = { ru: string; ko: string; zh: string };

export function isExtraMerchantLocale(
  locale: string,
): locale is ExtraMerchantLocale {
  return locale === "ru" || locale === "ko" || locale === "zh";
}

export const EXTRA_FLOWERS: Record<string, Tri> = {
  rose: { ru: "розы", ko: "장미", zh: "玫瑰" },
  lily: { ru: "лилии", ko: "백합", zh: "百合" },
  carnation: { ru: "гвоздики", ko: "카네이션", zh: "康乃馨" },
  gerbera: { ru: "герберы", ko: "거베라", zh: "非洲菊" },
  chrysanthemum: { ru: "хризантемы", ko: "국화", zh: "菊花" },
  hydrangea: { ru: "гортензии", ko: "수국", zh: "绣球花" },
  sunflower: { ru: "подсолнухи", ko: "해바라기", zh: "向日葵" },
  orchid: { ru: "орхидеи", ko: "난초", zh: "兰花" },
  tulip: { ru: "тюльпаны", ko: "튤립", zh: "郁金香" },
  "baby-breath": { ru: "гипсофила", ko: "안개꽃", zh: "满天星" },
  eucalyptus: { ru: "эвкалипт", ko: "유칼립투스", zh: "尤加利叶" },
  anthurium: { ru: "антуриумы", ko: "안스리움", zh: "红掌" },
  "mixed-flowers": { ru: "ассорти цветов", ko: "혼합 꽃", zh: "多种鲜花" },
};

export const EXTRA_OCCASIONS: Record<string, Tri> = {
  birthday: { ru: "день рождения", ko: "생일", zh: "生日" },
  romance: { ru: "признание в любви", ko: "사랑의 고백", zh: "表达爱意" },
  anniversary: { ru: "годовщина", ko: "기념일", zh: "纪念日" },
  congratulations: { ru: "поздравление", ko: "축하", zh: "祝贺" },
  condolences: { ru: "выражение соболезнований", ko: "조의", zh: "悼念" },
  wedding: { ru: "свадьба", ko: "결혼식", zh: "婚礼" },
  graduation: { ru: "выпускной", ko: "졸업", zh: "毕业" },
  christmas: { ru: "Рождество", ko: "크리스마스", zh: "圣诞节" },
  everyday: { ru: "без особого повода", ko: "일상적인 선물", zh: "日常赠礼" },
};

export const EXTRA_ARRANGEMENTS: Record<string, Tri> = {
  bouquet: { ru: "букет", ko: "꽃다발", zh: "花束" },
  "flower-basket": { ru: "корзина цветов", ko: "꽃바구니", zh: "花篮" },
  "flower-box": { ru: "цветы в коробке", ko: "꽃 상자", zh: "鲜花礼盒" },
  vase: { ru: "цветы в вазе", ko: "꽃병 꽂이", zh: "瓶插花" },
  "stand-tray": { ru: "напольная цветочная композиция", ko: "화환", zh: "落地花篮" },
  "stand-congrats": {
    ru: "поздравительная напольная композиция",
    ko: "축하 화환",
    zh: "祝贺花篮",
  },
  "stand-funeral": {
    ru: "траурная напольная композиция",
    ko: "근조 화환",
    zh: "悼念花篮",
  },
  "christmas-tree": {
    ru: "украшенная новогодняя ёлка",
    ko: "장식된 크리스마스트리",
    zh: "装饰圣诞树",
  },
};

export const EXTRA_DETAILS = {
  ru: {
    type: "Тип",
    flowers: "Цветы",
    contents: "Состав",
    occasion: "Повод",
    size: "Размер",
    succulent: "суккуленты",
    tree: "настоящая сосна, украшенная вручную",
  },
  ko: {
    type: "종류",
    flowers: "꽃",
    contents: "구성",
    occasion: "추천 행사",
    size: "크기",
    succulent: "다육식물",
    tree: "수작업으로 장식한 생소나무",
  },
  zh: {
    type: "类型",
    flowers: "花材",
    contents: "内容",
    occasion: "适用场合",
    size: "尺寸",
    succulent: "多肉植物",
    tree: "手工装饰的真松树",
  },
} as const;

type Gender = "m" | "f" | "n";
// Russian masculine, feminine, neuter; compound prefix; Korean; Chinese.
const COLORS: Record<string, [string, string, string, string, string, string]> = {
  black: ["чёрный", "чёрная", "чёрное", "чёрно", "검은색", "黑色"],
  white: ["белый", "белая", "белое", "бело", "흰색", "白色"],
  pink: ["розовый", "розовая", "розовое", "розово", "분홍색", "粉色"],
  blue: ["синий", "синяя", "синее", "сине", "파란색", "蓝色"],
  red: ["красный", "красная", "красное", "красно", "빨간색", "红色"],
  green: ["зелёный", "зелёная", "зелёное", "зелёно", "초록색", "绿色"],
  cream: ["кремовый", "кремовая", "кремовое", "кремово", "크림색", "奶油色"],
  brown: ["коричневый", "коричневая", "коричневое", "коричнево", "갈색", "棕色"],
  purple: ["фиолетовый", "фиолетовая", "фиолетовое", "фиолетово", "보라색", "紫色"],
  yellow: ["жёлтый", "жёлтая", "жёлтое", "жёлто", "노란색", "黄色"],
  orange: ["оранжевый", "оранжевая", "оранжевое", "оранжево", "주황색", "橙色"],
  gray: ["серый", "серая", "серое", "серо", "회색", "灰色"],
  grey: ["серый", "серая", "серое", "серо", "회색", "灰色"],
  burgundy: ["бордовый", "бордовая", "бордовое", "бордово", "버건디색", "酒红色"],
  silver: ["серебристый", "серебристая", "серебристое", "серебристо", "은색", "银色"],
  golden: ["золотистый", "золотистая", "золотистое", "золотисто", "금색", "金色"],
  lavender: ["лавандовый", "лавандовая", "лавандовое", "лавандово", "라벤더색", "淡紫色"],
  dark: ["тёмный", "тёмная", "тёмное", "тёмно", "어두운", "深色"],
  pastel: ["пастельный", "пастельная", "пастельное", "пастельно", "파스텔", "柔和色"],
  colorful: ["разноцветный", "разноцветная", "разноцветное", "разноцветно", "알록달록한", "彩色"],
  "light-blue": ["голубой", "голубая", "голубое", "голубо", "하늘색", "浅蓝色"],
  "dark-green": ["тёмно-зелёный", "тёмно-зелёная", "тёмно-зелёное", "тёмно-зелёно", "짙은 초록색", "深绿色"],
  "peach-colored": ["персиковый", "персиковая", "персиковое", "персиково", "복숭아색", "桃色"],
};

type Noun = {
  ru: string;
  gender: Gender;
  ko: string;
  zh: string;
};

const NOUNS: Record<string, Noun> = {
  wrapping: { ru: "упаковка", gender: "f", ko: "포장", zh: "包装" },
  paper: { ru: "упаковочная бумага", gender: "f", ko: "포장지", zh: "包装纸" },
  kraft: { ru: "крафтовая бумага", gender: "f", ko: "크라프트지", zh: "牛皮纸" },
  tissue: { ru: "тонкая упаковочная бумага", gender: "f", ko: "얇은 포장지", zh: "薄包装纸" },
  ribbon: { ru: "лента", gender: "f", ko: "리본", zh: "丝带" },
  bow: { ru: "бант", gender: "m", ko: "나비 리본", zh: "蝴蝶结" },
  mesh: { ru: "декоративная сетка", gender: "f", ko: "장식용 망사", zh: "装饰网纱" },
  box: { ru: "коробка", gender: "f", ko: "상자", zh: "礼盒" },
  basket: { ru: "корзина", gender: "f", ko: "바구니", zh: "花篮" },
  vase: { ru: "ваза", gender: "f", ko: "꽃병", zh: "花瓶" },
  fabric: { ru: "ткань", gender: "f", ko: "천", zh: "布料" },
  tulle: { ru: "фатин", gender: "m", ko: "튤", zh: "薄纱" },
  lace: { ru: "кружево", gender: "n", ko: "레이스", zh: "蕾丝" },
  plastic: { ru: "прозрачная плёнка", gender: "f", ko: "투명 필름", zh: "透明包装膜" },
  greenery: { ru: "зелень", gender: "f", ko: "장식용 잎사귀", zh: "绿叶" },
  card: { ru: "открытка", gender: "f", ko: "카드", zh: "贺卡" },
  sign: { ru: "табличка с надписью", gender: "f", ko: "메시지 팻말", zh: "留言牌" },
  natural: { ru: "натуральные материалы", gender: "m", ko: "천연 소재", zh: "天然材料" },
};

const VIETNAMESE: [RegExp, string][] = [
  [/giấy kraft/iu, "kraft paper"],
  [/giấy gói|giấy/iu, "paper"],
  [/ruy băng|ruy-băng/iu, "ribbon"],
  [/(?:^|\s)nơ(?:\s|$)/iu, "bow"],
  [/lưới/iu, "mesh"],
  [/hộp/iu, "box"],
  [/giỏ/iu, "basket"],
  [/bình/iu, "vase"],
  [/lá xanh/iu, "greenery"],
];

function render(
  key: string,
  colors: string[],
  modifiers: string[],
  locale: ExtraMerchantLocale,
): string {
  let noun = NOUNS[key]!;
  if (key === "paper" && (modifiers.includes("kraft") || modifiers.includes("craft"))) {
    noun = NOUNS.kraft!;
  } else if (key === "paper" && modifiers.includes("tissue")) {
    noun = NOUNS.tissue!;
  } else if (key === "basket" && modifiers.includes("woven")) {
    noun = { ru: "плетёная корзина", gender: "f", ko: "엮은 바구니", zh: "编织花篮" };
  } else if ((key === "ribbon" || key === "bow") && modifiers.includes("satin")) {
    noun =
      key === "ribbon"
        ? { ru: "атласная лента", gender: "f", ko: "새틴 리본", zh: "缎面丝带" }
        : { ru: "атласный бант", gender: "m", ko: "새틴 나비 리본", zh: "缎面蝴蝶结" };
  } else if (key === "wrapping" && modifiers.includes("lace")) {
    noun = NOUNS.lace!;
  }

  const unique =
    key === "greenery" && colors.length === 1 && colors[0] === "green"
      ? []
      : [...new Set(colors)];
  if (locale === "ko") {
    return [unique.map((c) => COLORS[c]![4]).join("·"), noun.ko]
      .filter(Boolean)
      .join(" ");
  }
  if (locale === "zh") {
    return `${unique.map((c) => COLORS[c]![5]).join("和")}${noun.zh}`;
  }
  if (!unique.length) return noun.ru;
  if (key === "natural") {
    return `${noun.ru} (${unique.map((c) => COLORS[c]![0]).join(", ")})`;
  }
  const index = noun.gender === "m" ? 0 : noun.gender === "f" ? 1 : 2;
  const last = COLORS[unique[unique.length - 1]!]![index]!;
  const prefix = unique
    .slice(0, -1)
    .map((c) => `${COLORS[c]![3]}-`)
    .join("");
  return `${prefix}${last} ${noun.ru}`;
}

/** Translate packaging into ru, ko or zh without leaking English source text. */
export function extraPackaging(
  wrapping: string,
  locale: ExtraMerchantLocale,
): string {
  let text = wrapping.toLowerCase().replace(/\s+/g, " ").trim();
  if (!text) return "";
  text = text
    .replace(/\blight blue\b/g, "light-blue")
    .replace(/\bdark green\b/g, "dark-green");

  if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu.test(text)) {
    return [
      ...new Set(
        VIETNAMESE.filter(([re]) => re.test(text)).map(([, en]) =>
          render(en === "kraft paper" ? "kraft" : en, [], [], locale),
        ),
      ),
    ].join(locale === "zh" ? "、" : ", ");
  }

  const tokens = text.match(/[a-z]+(?:-[a-z]+)*|[,.;]/g) || [];
  const out: string[] = [];
  let colors: string[] = [];
  let modifiers: string[] = [];
  let wrapped = false;

  const flush = () => {
    if (wrapped && colors.length) {
      out.push(render("wrapping", colors, [], locale));
    }
    colors = [];
    modifiers = [];
    wrapped = false;
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (COLORS[token]) {
      colors.push(token);
      continue;
    }
    if (["kraft", "craft", "tissue", "woven", "satin"].includes(token)) {
      modifiers.push(token);
      if (token === "kraft" && tokens[i + 1] !== "paper") {
        out.push(render("kraft", colors, [], locale));
        colors = [];
        modifiers = [];
      }
      continue;
    }
    if (token === "wrapped" || token === "in") {
      if (token === "wrapped") wrapped = true;
      continue;
    }
    if (token === "and") continue;

    let key: string | null = null;
    if (["paper"].includes(token)) key = "paper";
    else if (["wrapping", "wrap"].includes(token)) key = "wrapping";
    else if (["ribbon", "ribbons"].includes(token)) key = "ribbon";
    else if (["bow", "bows"].includes(token)) key = "bow";
    else if (["mesh", "box", "basket", "vase", "fabric", "tulle", "lace", "plastic"].includes(token))
      key = token;
    else if (["greenery", "foliage"].includes(token)) key = "greenery";
    else if (["note", "card"].includes(token)) key = "card";
    else if (token === "sign") key = "sign";
    else if (token === "materials" && modifiers.includes("natural")) key = "natural";

    if (token === "natural") {
      modifiers.push(token);
      continue;
    }

    if (key) {
      const next = tokens[i + 1];
      // Compound nouns: "wrapping paper", "mesh wrapping", "lace wrapping".
      if (key === "wrapping" && next === "paper") continue;
      if (
        (key === "mesh" || key === "lace" || key === "tulle" || key === "fabric") &&
        (next === "wrapping" || next === "wrap" || next === "fabric")
      ) {
        i++;
      }
      if (key === "paper" && next === "wrapping") i++;
      out.push(render(key, colors, modifiers, locale));
      colors = [];
      modifiers = [];
      wrapped = false;
      continue;
    }

    if (
      [",", ".", ";", "with", "accents", "flowers", "touch", "colors", "tones"].includes(
        token,
      )
    ) {
      flush();
    }
  }
  flush();

  // Keep only actual packaging, matching the existing vi/en behavior.
  if (
    !/\b(paper|wrap|wrapping|wrapped|ribbon|ribbons|bow|bows|mesh|box|basket|vase|kraft|greenery)\b/.test(
      text,
    )
  ) {
    return "";
  }
  return [...new Set(out)].join(locale === "zh" ? "、" : ", ");
}
