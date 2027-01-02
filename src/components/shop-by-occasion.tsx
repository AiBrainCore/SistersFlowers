import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import {
  categoryDisplayName,
  type CategoryPublic,
} from "@/lib/category-constants";
import { OCCASION_SHOWCASE } from "@/lib/occasion-showcase";

export function ShopByOccasion({
  locale,
  dictionary,
  categories,
  imageAlt,
}: {
  locale: Locale;
  dictionary: Dictionary;
  categories: CategoryPublic[];
  imageAlt: (name: string) => string;
}) {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const cards = OCCASION_SHOWCASE.flatMap((entry) => {
    const cat = bySlug.get(entry.slug);
    return cat && (cat.productCount ?? 0) > 0 ? [{ ...cat, image: entry.image }] : [];
  });

  if (cards.length === 0) return null;

  const t = dictionary.home;

  return (
    <section className="mx-auto max-w-[75rem] px-4 pt-3 pb-3 sm:px-5 sm:pt-4 sm:pb-4">
      <h2 className="text-[clamp(1.45rem,3vw,2rem)] leading-tight font-semibold tracking-tight text-forest">
        {t.occasionsTitle}
      </h2>
      <p className="mt-1 text-[13px] text-moss">{t.occasionsBody}</p>
      <ul className="-mx-1 mt-2.5 flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain px-1 pt-1 pb-2 lg:justify-between">
        {cards.map((card) => {
          const name = categoryDisplayName(card, locale);
          return (
            <li key={card.slug} className="w-[4.875rem] shrink-0 snap-start lg:w-[6.25rem] xl:w-[7rem]">
              <Link href={`/${locale}/shop?category=${card.slug}`} prefetch={false}
                className="group flex h-full flex-col items-center gap-1.5 rounded-lg text-center text-[12px] leading-snug font-medium text-forest focus-visible:outline-2 focus-visible:outline-citrus sm:text-[13px]">
                <span className="relative block size-[4.5rem] overflow-hidden rounded-full bg-cream lg:size-[5.5rem] xl:size-[6.25rem]">
                  <Image
                    src={card.image}
                    alt={imageAlt(name)}
                    aria-hidden="true"
                    fill
                    sizes="(min-width: 1280px) 100px, (min-width: 1024px) 88px, 72px"
                    quality={55}
                    loading="lazy"
                    className="object-cover motion-safe:transition-transform lg:motion-safe:group-hover:scale-[1.04]"
                  />
                </span>
                <span className="w-full hyphens-auto [overflow-wrap:anywhere] group-hover:text-citrus">{name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
