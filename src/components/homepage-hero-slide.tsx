import { getImageProps } from "next/image";
import Link from "next/link";
import type { HomeHeroSlideData, HomeHeroTemplate } from "@/lib/homepage-hero";
import styles from "./homepage-hero.module.css";

const MOBILE_MEDIA = "(width < 768px)";
const DESKTOP_MEDIA = "(width >= 768px)";
const MOBILE_SIZES = "(max-width: 639px) calc(100vw - 32px), calc(100vw - 40px)";
const SIZES: Record<HomeHeroTemplate, string> = {
  editorial: `(min-width: 1200px) 568px, (min-width: 768px) 49vw, ${MOBILE_SIZES}`,
  campaign: `(min-width: 1200px) 1160px, ${MOBILE_SIZES}`,
  minimal: `(min-width: 1200px) 468px, (min-width: 768px) 42vw, (max-width: 639px) calc(100vw - 58px), calc(100vw - 66px)`,
};

function HeroPhoto({ template, slide, primary, deferPhoto }: {
  template: HomeHeroTemplate;
  slide: HomeHeroSlideData;
  primary: boolean;
  deferPhoto: boolean;
}) {
  const common = { fill: true, alt: slide.copy.imageAlt, quality: 50, loading: "eager" as const };
  const { props: desktop } = getImageProps({
    ...common,
    src: slide.desktopImage,
    sizes: SIZES[template],
    fetchPriority: primary ? "high" : "auto",
  });
  const mobile = slide.mobileImage && slide.mobileImage !== slide.desktopImage
    ? getImageProps({ ...common, src: slide.mobileImage, sizes: MOBILE_SIZES }).props
    : null;
  const { src, srcSet, alt, ...img } = desktop;
  const contents = (
    <picture>
      {mobile && <source media={MOBILE_MEDIA} sizes={mobile.sizes}
        srcSet={deferPhoto ? undefined : mobile.srcSet} data-hero-srcset={deferPhoto ? mobile.srcSet : undefined} />}
      {/* getImageProps supplies Next's optimized candidates for this art-directed picture. */}
      <img {...img} alt={alt} srcSet={deferPhoto ? undefined : srcSet} src={deferPhoto ? undefined : src}
        data-hero-srcset={deferPhoto ? srcSet : undefined} data-hero-src={deferPhoto ? src : undefined} />
    </picture>
  );

  return (
    <>
      {primary && (
        <>
          <link rel="preload" as="image" media={mobile ? DESKTOP_MEDIA : undefined}
            imageSrcSet={desktop.srcSet} imageSizes={desktop.sizes} fetchPriority="high" />
          {mobile && <link rel="preload" as="image" media={MOBILE_MEDIA}
            imageSrcSet={mobile.srcSet} imageSizes={mobile.sizes} fetchPriority="high" />}
        </>
      )}
      {slide.imageHref ? (
        <Link href={slide.imageHref} prefetch={false} aria-label={slide.copy.imageAlt}
          className={`${styles.photo} ${styles.photoLink}`}>
          {contents}
        </Link>
      ) : <div className={styles.photo}>{contents}</div>}
    </>
  );
}

export function HomeHeroSlide({ template, slide, primary = false, deferPhoto = false }: {
  template: HomeHeroTemplate;
  slide: HomeHeroSlideData;
  primary?: boolean;
  deferPhoto?: boolean;
}) {
  const { copy } = slide;
  // The first slide carries the page H1; the rest are section headings.
  const Heading = primary ? "h1" : "h2";
  return (
    <article data-hero-template={template} data-holiday-theme={slide.theme} className={`${styles.slide} ${styles[template] ?? ""}`}>
      <div className={styles.copy}>
        {copy.kicker && <p className={styles.kicker}>{copy.kicker}</p>}
        <Heading className={styles.title}>{copy.title}</Heading>
        {copy.body && <p className={styles.body}>{copy.body}</p>}
        {slide.badge && <p className={styles.badge}>{slide.badge}</p>}
        <div className={styles.actions}>
          <Link href={slide.href} className={styles.cta} prefetch={false}>{copy.cta}</Link>
          {slide.price && (
            <p className={styles.price}>
              {slide.compareAt && <s>{slide.compareAt}</s>} {slide.price}
            </p>
          )}
        </div>
      </div>
      <HeroPhoto template={template} slide={slide} primary={primary} deferPhoto={deferPhoto} />
    </article>
  );
}
