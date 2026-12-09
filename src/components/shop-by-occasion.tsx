import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import {
  categoryDisplayName,
  type CategoryPublic,
} from "@/lib/category-constants";
import { OCCASION_SHOWCASE } from "@/lib/occasion-showcase";
import { Reveal } from "@/components/reveal";

type OccasionCard = {
  slug: string;
  nameEn: string;
  nameVi: string;
  image: string;
  mood: "playful" | "warm" | "refined" | "calm";
};

export function ShopByOccasion({
  locale,
  dictionary,
  categories,
}: {
  locale: Locale;
  dictionary: Dictionary;
  categories: CategoryPublic[];
}) {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const cards: OccasionCard[] = [];

  for (const entry of OCCASION_SHOWCASE) {
    const cat = bySlug.get(entry.slug);
    if (!cat || (cat.productCount ?? 0) <= 0) continue;
    cards.push({
      slug: cat.slug,
      nameEn: cat.nameEn,
      nameVi: cat.nameVi,
      image: entry.image,
      mood: entry.mood,
    });
  }

  if (cards.length === 0) return null;

  const t = dictionary.home;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-5 sm:py-14">
      <Reveal>
        <h2 className="serif text-3xl text-forest sm:text-4xl lg:whitespace-nowrap">
          {t.occasionsTitle}
        </h2>
        <p className="mt-3 max-w-xl text-base leading-7 text-moss">
          {t.occasionsBody}
        </p>
      </Reveal>

      {/* Mobile: snap rail · Desktop: 3×3 (9 occasions) with capped width so cards stay compact */}
      <div
        className="mt-7 flex gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] snap-x snap-mandatory scroll-px-4 sm:mt-8 sm:gap-3.5 md:mx-auto md:grid md:max-w-4xl md:grid-cols-3 md:gap-4 md:overflow-visible md:pb-0 md:snap-none lg:max-w-5xl lg:gap-5 [&::-webkit-scrollbar]:hidden"
        role="list"
      >
        {cards.map((card, index) => {
          const name = categoryDisplayName(card, locale);
          const calm = card.mood === "calm";
          return (
            <Reveal
              key={card.slug}
              delay={(index % 3) as 0 | 1 | 2 | 3}
              className="w-[42%] max-w-[11.5rem] shrink-0 snap-start sm:w-[38%] sm:max-w-[13rem] md:w-auto md:max-w-none md:shrink"
            >
              <div role="listitem" className="h-full">
                <Link
                  href={`/${locale}/shop?category=${card.slug}`}
                  className={`group relative block aspect-[3/4] overflow-hidden rounded-[1.15rem] outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-citrus ${
                    calm
                      ? "shadow-[0_8px_24px_rgba(44,41,38,0.06)]"
                      : "shadow-[0_10px_28px_rgba(44,41,38,0.08)]"
                  } transition duration-500 ease-out motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-[0_16px_36px_rgba(44,41,38,0.12)]`}
                >
                  <Image
                    src={card.image}
                    alt={
                      locale === "vi"
                        ? `Hoa ${name} — Sisters Flowers`
                        : `${name} flowers — Sisters Flowers`
                    }
                    fill
                    sizes="(min-width: 1024px) 280px, (min-width: 768px) 240px, 42vw"
                    quality={68}
                    loading="lazy"
                    className={`object-cover transition duration-700 ease-out ${
                      calm
                        ? "motion-safe:group-hover:scale-[1.03]"
                        : "motion-safe:group-hover:scale-105"
                    }`}
                  />
                  {/* Soft bottom read gradient — keeps glass label legible */}
                  <div
                    aria-hidden
                    className={`pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t ${
                      calm
                        ? "from-forest/35 via-forest/10 to-transparent"
                        : "from-forest/40 via-forest/12 to-transparent"
                    }`}
                  />
                  <div
                    className={`glass-label absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 ${
                      calm ? "opacity-95" : ""
                    }`}
                  >
                    <span className="serif text-[15px] leading-tight text-forest sm:text-base">
                      {name}
                    </span>
                    <span
                      aria-hidden
                      className={`shrink-0 text-[11px] text-citrus transition duration-300 ${
                        calm
                          ? "opacity-50"
                          : "opacity-60 motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:opacity-100"
                      }`}
                    >
                      →
                    </span>
                  </div>
                </Link>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
