import type { HolidaySlug } from "@/lib/holidays";
import type { CityQuerySlug } from "@/lib/city-slugs";

export type HolidayCopy = {
  name: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  banner: string;
  cta: string;
  intro: string;
  coverAlt: string;
  collection: string;
  guideTitle: string;
  guide: [string, string][];
  faq: [string, string];
};

export const en = {
  ui: {
    home: "Home",
    breadcrumb: "Breadcrumb",
    indexTitle: "Holiday flowers in {city}",
    indexSeoTitle: "Holiday Flowers in {city}",
    indexDescription: "Choose flowers for Tết, Valentine's Day, 8 March and other holidays in {city}. See the next dates and order from Sisters Flowers.",
    indexIntro: "A calendar of the coming holidays in {city}, with a selection of fresh flowers for each one.",
    today: "Today",
    tomorrow: "Tomorrow",
    inDays: "In {days} days",
    from: "From {price}",
    upTo: "Up to −{percent}%",
    choose: "Choose flowers",
    count: "{count} designs",
    more: "See more in the catalog",
    empty: "This selection is being updated. Browse the full catalog in the meantime.",
    custom: "Request a custom bouquet",
    faqTitle: "Questions about {name} flowers",
    whenQ: "When is {name}?",
    whenA: "{name} falls on {date}.",
    priceQ: "How much do {name} flowers cost in {city}?",
    priceA: "In this selection, prices start at {price}. Each product page shows the available sizes and the exact price.",
    deliveryQ: "Where can I order {name} flower delivery in {city}?",
    deliveryA: "Sisters Flowers {city} delivers from its studio at {address}. Choose your delivery date at checkout, or pick up the order at the studio.",
    studioTitle: "Delivery and pickup in {city}",
    deliveryInfo: "Delivery details",
    call: "Call",
    maps: "Open in Google Maps",
    otherCity: "Need flowers in {other}?",
    upcoming: "More holidays in {city}",
    allHolidays: "All holidays",
    occasionAlt: "Flowers for {name} in {city}",
    productAlt: "{product} for {name}",
    homeKicker: "Flower shop · {city}",
    homeTitle: "Flower shop in {city}",
    homeBody: "Fresh bouquets and baskets, arranged by hand and delivered in the city.",
    seasonalKicker: "Seasonal · {city}",
    birthdayTitle: "Birthday flowers in {city}",
    birthdayKicker: "Every day",
    birthdayBody: "Bright bouquets for family, friends and colleagues.",
    birthdayCta: "See birthday flowers",
    customTitle: "Custom bouquets in {city}",
    customKicker: "Made for you",
    customBody: "Tell us your colours, budget and occasion, and our florists will design it.",
    customCta: "Design a bouquet",
  },
  city: {
    danang: "Our Da Nang studio is in Hòa Cường ward, close to the Han River. Orders go to homes, offices and hotels across the city.",
    dalat: "Our Da Lat studio is on Thi Sách street in Cam Ly, a short drive from the city centre and Xuân Hương Lake.",
  } as Record<CityQuerySlug, string>,
  items: {
    tet: {
      name: "Tết",
      title: "Tết flowers in {city}",
      seoTitle: "Tết Flowers in {city} | Lunar New Year",
      seoDescription: "Order Tết flowers in {city}: yellow, orange and red baskets and bouquets for your home and New Year visits. Delivery or pickup.",
      banner: "Golden and red arrangements to welcome the Lunar New Year.",
      cta: "Shop Tết flowers",
      intro: "Warm yellow, orange and red flowers for the family table and for New Year visits in {city}.",
      coverAlt: "Yellow rose basket with a ribbon, chosen for Tết",
      collection: "Tết baskets and bouquets",
      guideTitle: "Choosing flowers for Tết",
      guide: [
        ["For the home", "A low basket of yellow and orange roses sits well on a living-room table or sideboard."],
        ["For New Year visits", "A hand-tied bouquet is easy to carry when you visit parents, relatives or teachers."],
        ["Festive colours", "Yellow stands for prosperity and red for luck, which is why both lead this selection."],
      ],
      faq: ["Which flower colours are best for Tết?", "Yellow, orange and red are the traditional Tết colours in Vietnam. They symbolise prosperity, luck and a fresh start."],
    },
    valentine: {
      name: "Valentine's Day",
      title: "Valentine's flowers in {city}",
      seoTitle: "Valentine's Day Flowers in {city} | Red Roses",
      seoDescription: "Send Valentine's Day flowers in {city} on 14 February. Red rose bouquets, heart-shaped designs and rose baskets with local delivery.",
      banner: "Red roses and heart-shaped bouquets for 14 February.",
      cta: "Shop Valentine's roses",
      intro: "Red roses for 14 February, from a simple hand-tied bunch to a full heart of blooms, delivered in {city}.",
      coverAlt: "Heart-shaped red rose bouquet edged with white baby's breath",
      collection: "Red roses for Valentine's Day",
      guideTitle: "Choosing Valentine's roses",
      guide: [
        ["A classic gesture", "A compact bouquet of red roses suits a dinner date or a first Valentine's together."],
        ["A statement", "Heart-shaped and large round bouquets make the moment feel like an occasion."],
        ["For the office or home", "A rose basket needs no vase and stays on display where it is delivered."],
      ],
      faq: ["What flowers should I give on Valentine's Day?", "Red roses are the classic choice for love. For a softer look, choose roses mixed with white or pink blooms."],
    },
    "god-of-wealth": {
      name: "God of Wealth Day",
      title: "God of Wealth Day flowers in {city}",
      seoTitle: "God of Wealth Day Flowers in {city}",
      seoDescription: "Flowers for God of Wealth Day in {city}: red and gold baskets and stands for shops, offices and the first business day of the year.",
      banner: "Red and gold baskets and stands for a prosperous business year.",
      cta: "Shop prosperity flowers",
      intro: "Red and gold arrangements for shops, offices and business partners in {city} on the tenth day of the lunar new year.",
      coverAlt: "Tall flower stand of yellow and orange blooms",
      collection: "Baskets and stands for business",
      guideTitle: "Choosing flowers for God of Wealth Day",
      guide: [
        ["For a counter or desk", "A flower basket fits a reception desk, shop counter or meeting room."],
        ["For a reopening", "A tall stand is visible from the street and suits a shop front or lobby."],
        ["For partners and clients", "Write your company greeting in the card message at checkout."],
      ],
      faq: ["What is God of Wealth Day?", "Ngày vía Thần Tài falls on the tenth day of the first lunar month. Businesses in Vietnam mark it with wishes for prosperity."],
    },
    "lantern-festival": {
      name: "Lantern Festival",
      title: "Lantern Festival flowers in {city}",
      seoTitle: "Lantern Festival Flowers in {city}",
      seoDescription: "Lilies, carnations and roses for the first full moon of the lunar year in {city}. Fresh bouquets for family with local delivery.",
      banner: "Lilies and carnations for the first full moon of the year.",
      cta: "Shop full moon flowers",
      intro: "Lilies, carnations and roses for family gatherings on the first full moon of the lunar year in {city}.",
      coverAlt: "Bouquet of pink lilies wrapped in kraft paper",
      collection: "Lilies and roses for the full moon",
      guideTitle: "Choosing flowers for the full moon",
      guide: [
        ["Lilies", "Lilies are a long-standing favourite for full moon days and open over several days."],
        ["For parents", "Carnations express gratitude and suit a visit to parents or grandparents."],
        ["For a partner", "In East Asia the Lantern Festival is also a romantic evening, so roses fit well."],
      ],
      faq: ["What is Rằm tháng Giêng?", "It is the full moon on the fifteenth day of the first lunar month, known in English as the Lantern Festival."],
    },
    "womens-day": {
      name: "Women's Day",
      title: "Women's Day flowers in {city}",
      seoTitle: "8 March Flowers in {city} | Women's Day",
      seoDescription: "Order Women's Day flowers in {city} for 8 March. Tulips, hydrangeas and soft pink bouquets for mothers, partners and colleagues.",
      banner: "Tulips, hydrangeas and soft pink bouquets for 8 March.",
      cta: "Shop 8 March flowers",
      intro: "Tulips, hydrangeas and pastel roses for the women you appreciate, delivered in {city} for 8 March.",
      coverAlt: "Pink tulip bouquet with baby's breath in kraft paper",
      collection: "Bouquets for 8 March",
      guideTitle: "Choosing flowers for 8 March",
      guide: [
        ["For your mother", "Carnations and hydrangeas are a warm, lasting way to say thank you."],
        ["For your partner", "Tulips or a generous bouquet of pink roses feel personal and celebratory."],
        ["For colleagues", "Smaller bouquets work well when a whole team is being thanked."],
      ],
      faq: ["Which flowers are popular on 8 March?", "Tulips, roses, carnations and hydrangeas are popular choices for International Women's Day."],
    },
    "white-day": {
      name: "White Day",
      title: "White Day flowers in {city}",
      seoTitle: "White Day Flowers in {city} | 14 March",
      seoDescription: "White roses and soft white bouquets for White Day on 14 March in {city}. Order online for delivery or studio pickup.",
      banner: "White roses to return the love on 14 March.",
      cta: "Shop white roses",
      intro: "White roses and airy white bouquets for 14 March, the day to return a Valentine's gift in {city}.",
      coverAlt: "Bouquet of white roses wrapped in white paper",
      collection: "White bouquets for 14 March",
      guideTitle: "Choosing White Day flowers",
      guide: [
        ["Pure white", "An all-white rose bouquet matches the spirit of the day."],
        ["A touch of colour", "A little blue or blush keeps the look light and adds personality."],
        ["Something light", "Baby's breath is delicate and dries beautifully after the day."],
      ],
      faq: ["What is White Day?", "White Day is celebrated on 14 March, one month after Valentine's Day, as a day to return gifts and affection."],
    },
  } as Record<HolidaySlug, HolidayCopy>,
};

export type HolidayDictionary = typeof en;
