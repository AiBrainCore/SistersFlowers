import { AdminShell } from "@/app/admin/_shell";
import {
  approveProductReviewAction,
  hideProductReviewAction,
} from "@/app/admin/reviews/actions";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

export const dynamic = "force-dynamic";

const FILTERS = ["pending", "approved", "hidden"] as const;

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; saved?: string; error?: string }>;
}) {
  await requireStaff({ minRole: "manager", pathname: "/admin/reviews" });
  const { locale, t } = await getAdminT();
  const raw = await searchParams;
  const status = FILTERS.includes(raw.status as (typeof FILTERS)[number])
    ? (raw.status as (typeof FILTERS)[number])
    : "pending";
  const reviews = await prisma.productReview.findMany({
    where: { status },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      product: { select: { slug: true, nameEn: true, nameVi: true, sku: true } },
    },
  });
  const feedUrl = `${PUBLIC_SITE_ORIGIN}/feeds/google-product-reviews.xml`;

  return (
    <AdminShell title={t.reviews.title} section="reviews">
      <p style={{ maxWidth: 720, lineHeight: 1.6, opacity: 0.85 }}>{t.reviews.intro}</p>
      <p style={{ marginBottom: 16, wordBreak: "break-all" }}>
        {t.reviews.feedLabel}:{" "}
        <a href={feedUrl} target="_blank" rel="noopener noreferrer">
          {feedUrl}
        </a>
      </p>
      {raw.saved ? (
        <p style={{ color: "#5c6b52" }}>{t.common.saved}</p>
      ) : null}
      {raw.error ? <p className="studio-form-error">{t.reviews.empty}</p> : null}
      <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {FILTERS.map((filter) => (
          <a
            key={filter}
            href={`/admin/reviews?status=${filter}`}
            className={filter === status ? "admin-btn" : "admin-btn secondary"}
          >
            {t.reviews[filter]}
          </a>
        ))}
      </p>
      {reviews.length === 0 ? <p>{t.reviews.empty}</p> : null}
      <div style={{ display: "grid", gap: 12 }}>
        {reviews.map((review) => {
          const name =
            locale === "vi"
              ? review.product.nameVi || review.product.nameEn
              : review.product.nameEn || review.product.nameVi;
          return (
            <article key={review.id} className="admin-card">
              <p style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>
                {t.reviews.product}: {name} · {review.product.sku}
              </p>
              <p style={{ margin: "8px 0" }}>
                <strong>{review.displayName || t.reviews.guest}</strong>
                {" · "}
                {"★".repeat(review.stars)}
              </p>
              <p style={{ margin: "0 0 12px", lineHeight: 1.55 }}>{review.body}</p>
              <div style={{ display: "flex", gap: 8 }}>
                {review.status !== "approved" ? (
                  <form action={approveProductReviewAction}>
                    <input type="hidden" name="id" value={review.id} />
                    <button type="submit" className="admin-btn">
                      {t.reviews.approve}
                    </button>
                  </form>
                ) : null}
                {review.status !== "hidden" ? (
                  <form action={hideProductReviewAction}>
                    <input type="hidden" name="id" value={review.id} />
                    <button type="submit" className="admin-btn secondary">
                      {t.reviews.hide}
                    </button>
                  </form>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </AdminShell>
  );
}
