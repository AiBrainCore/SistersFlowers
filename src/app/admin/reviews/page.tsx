import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import {
  approveProductReviewAction,
  hideProductReviewAction,
  refreshGoogleReviewsAction,
} from "@/app/admin/reviews/actions";
import { CopyReviewFeedLink } from "@/app/admin/reviews/copy-link";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { listApprovedReviewsForFeed } from "@/lib/google-merchant/product-reviews";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";
import {
  getStudioGoogleFromDb,
  pickHomepageGuestReviews,
} from "@/lib/google-reviews-sync";
import { studioGoogleListingUrl } from "@/lib/guest-reviews";
import styles from "./reviews.module.css";

export const dynamic = "force-dynamic";

const FILTERS = ["pending", "approved", "hidden"] as const;

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    saved?: string;
    error?: string;
    refreshed?: string;
  }>;
}) {
  const staff = await requireStaff({
    minRole: "manager",
    pathname: "/admin/reviews",
  });
  const { locale, t } = await getAdminT();
  const u = t.reviews.ui;
  const raw = await searchParams;
  const status = FILTERS.includes(raw.status as (typeof FILTERS)[number])
    ? (raw.status as (typeof FILTERS)[number])
    : "pending";

  const [reviews, grouped, eligible, google, homepage] = await Promise.all([
    prisma.productReview.findMany({
      where: { status },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        product: {
          select: {
            slug: true,
            nameEn: true,
            nameVi: true,
            nameRu: true,
            nameKo: true,
            nameZh: true,
            sku: true,
          },
        },
      },
    }),
    prisma.productReview.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    listApprovedReviewsForFeed(),
    getStudioGoogleFromDb(),
    pickHomepageGuestReviews(3),
  ]);

  const counts = Object.fromEntries(
    grouped.map((row) => [row.status, row._count._all]),
  );
  const eligibleCount = eligible.length;
  const feedUrl = `${PUBLIC_SITE_ORIGIN}/feeds/google-product-reviews.xml`;
  const totalGoogle = google.profiles.reduce(
    (sum, p) => sum + (p.reviewCount ?? 0),
    0,
  );
  const dateLocale =
    {
      vi: "vi-VN",
      en: "en-GB",
      ru: "ru-RU",
      ko: "ko-KR",
      zh: "zh-CN",
    }[locale] ?? "en-GB";
  const formatDate = (date: Date) =>
    new Intl.DateTimeFormat(dateLocale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(date);

  return (
    <AdminShell title={t.reviews.title} section="reviews" hideCityBar>
      <div className={styles.page}>
        {raw.saved ? (
          <p className={styles.success} role="status">
            {t.common.saved}
          </p>
        ) : null}
        {raw.refreshed ? (
          <p className={styles.success} role="status">
            {u.refreshed}
          </p>
        ) : null}
        {raw.error ? (
          <p className={styles.error} role="alert">
            {raw.error === "refresh" ? u.refreshFailed : u.error}
          </p>
        ) : null}

        <section className={styles.card}>
          <h2>{u.websiteTitle}</h2>
          <nav className={styles.tabs} aria-label={u.websiteTitle}>
            {FILTERS.map((filter) => (
              <Link
                key={filter}
                href={`/admin/reviews?status=${filter}`}
                aria-current={status === filter ? "page" : undefined}
                className={status === filter ? styles.tabActive : styles.tab}
              >
                {u[filter]} <span>{counts[filter] ?? 0}</span>
              </Link>
            ))}
          </nav>
          <div className={styles.reviews}>
            {reviews.length === 0 ? (
              <p className={styles.empty}>{t.reviews.empty}</p>
            ) : null}
            {reviews.map((review) => {
              const p = review.product;
              const name =
                {
                  vi: p.nameVi,
                  en: p.nameEn,
                  ru: p.nameRu,
                  ko: p.nameKo,
                  zh: p.nameZh,
                }[locale] || p.nameEn;
              return (
                <article key={review.id} className={styles.review}>
                  <div className={styles.reviewHead}>
                    <Link href={`/${locale}/shop/${p.slug}`} target="_blank">
                      {name}
                    </Link>
                    <div className={styles.stars}>
                      <span aria-hidden="true">
                        {"★".repeat(Math.max(0, Math.min(5, review.stars)))}
                        <span className={styles.emptyStars}>
                          {"★".repeat(
                            Math.max(
                              0,
                              5 - Math.max(0, Math.min(5, review.stars)),
                            ),
                          )}
                        </span>
                      </span>
                      <span className={styles.starLabel}>
                        {u.starLabels[review.stars - 1] ?? `${review.stars}/5`}
                      </span>
                    </div>
                  </div>
                  <p className={styles.body}>{review.body}</p>
                  <div className={styles.reviewMeta}>
                    <span>{review.displayName || t.reviews.guest}</span>
                    <time dateTime={review.createdAt.toISOString()}>
                      {formatDate(review.createdAt)}
                    </time>
                  </div>
                  <div className={`${styles.actions} ${styles.reviewActions}`}>
                    {review.status !== "approved" ? (
                      <form action={approveProductReviewAction}>
                        <input type="hidden" name="id" value={review.id} />
                        <input type="hidden" name="filter" value={status} />
                        <button type="submit" className={styles.primary}>
                          {u.approve}
                        </button>
                      </form>
                    ) : null}
                    {review.status !== "hidden" ? (
                      <form action={hideProductReviewAction}>
                        <input type="hidden" name="id" value={review.id} />
                        <input type="hidden" name="filter" value={status} />
                        <button type="submit" className={styles.secondary}>
                          {u.hide}
                        </button>
                      </form>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className={styles.card}>
          <h2>{u.feedTitle}</h2>
          <p className={styles.help}>{u.feedHelp}</p>
          <p className={styles.count}>
            {u.approvedCount}: <strong>{eligibleCount}</strong>
          </p>
          <div className={styles.feed}>
            <a href={feedUrl} target="_blank" rel="noopener noreferrer">
              {feedUrl}
            </a>
            <div className={styles.actions}>
              <CopyReviewFeedLink
                url={feedUrl}
                copy={u.copy}
                copied={u.copied}
                failed={u.copyFailed}
              />
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.sectionHead}>
            <h2>{u.googleTitle}</h2>
            {staff.role === "owner" ? (
              <form action={refreshGoogleReviewsAction}>
                <button type="submit" className={styles.secondary}>
                  {u.refresh}
                </button>
              </form>
            ) : null}
          </div>
          <p className={styles.help}>{u.googleHelp}</p>
          <div className={styles.stores}>
            {google.profiles.map((profile) => {
              const href = studioGoogleListingUrl(profile);
              return (
                <div className={styles.store} key={profile.slug}>
                  <strong>
                    {profile.slug === "danang" ? u.danang : u.dalat}
                  </strong>
                  <div className={styles.rating}>
                    <span>★ {profile.rating?.toFixed(1) ?? "—"}</span>
                    <span>
                      {u.reviewCount}: {profile.reviewCount ?? 0}
                    </span>
                  </div>
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {u.viewGoogle} ↗
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className={styles.count}>
            {u.total}: <strong>{totalGoogle}</strong>
          </p>
          <details className={styles.details} open>
            <summary>{u.homepage}</summary>
            <div className={styles.reviews}>
              {homepage.map((review) => (
                <blockquote key={review.id} className={styles.quote}>
                  <div
                    className={styles.stars}
                    aria-label={`${review.stars}/5`}
                  >
                    {"★".repeat(review.stars)}
                  </div>
                  <p className={styles.body}>“{review.quote}”</p>
                  <footer>
                    {review.name} ·{" "}
                    {review.studio === "danang"
                      ? u.danang
                      : review.studio === "dalat"
                        ? u.dalat
                        : review.meta}
                  </footer>
                </blockquote>
              ))}
            </div>
          </details>
        </section>
      </div>
    </AdminShell>
  );
}
