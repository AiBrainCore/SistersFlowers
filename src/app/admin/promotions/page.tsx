import { AdminShell } from "@/app/admin/_shell";
import {
  deletePromotionAction,
  savePromotionAction,
} from "@/app/admin/promotions/actions";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { listAllPromotionsAdmin, MAX_PROMO_PERCENT } from "@/lib/promotions";
import { ymdInSaigon } from "@/lib/saigon-date";

function toYmd(d: Date) {
  return ymdInSaigon(d);
}

export default async function AdminPromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { saved, error } = await searchParams;
  const { locale, t } = await getAdminT();
  const [promotions, cities, categories] = await Promise.all([
    listAllPromotionsAdmin(),
    prisma.city.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.category.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  const today = ymdInSaigon();
  const cityLabel = (c: { nameEn: string; nameVi: string }) =>
    locale === "vi" ? c.nameVi || c.nameEn : c.nameEn || c.nameVi;
  const catLabel = (c: { nameEn: string; nameVi: string }) =>
    locale === "vi" ? c.nameVi || c.nameEn : c.nameEn || c.nameVi;

  return (
    <AdminShell title={t.promotions.title} section="promotions">
      {saved ? (
        <p style={{ marginBottom: 16, color: "#5c6b52" }}>{t.promotions.saved}</p>
      ) : null}
      {error === "products" ? (
        <p style={{ marginBottom: 16, color: "#8b3a3a" }}>
          {t.promotions.errorProducts}
        </p>
      ) : error ? (
        <p style={{ marginBottom: 16, color: "#8b3a3a" }}>{t.promotions.error}</p>
      ) : null}

      <p style={{ fontSize: 14, opacity: 0.75, maxWidth: 720, lineHeight: 1.7 }}>
        {t.promotions.intro}
      </p>

      <form
        action={savePromotionAction}
        className="admin-card"
        style={{ maxWidth: 860, marginTop: 20 }}
      >
        <strong style={{ display: "block", marginBottom: 12 }}>
          {t.promotions.addNew}
        </strong>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.promotions.name}</span>
            <input name="name" required placeholder="Christmas −10%" />
          </label>
          <label className="admin-field">
            <span>{t.promotions.percentOff}</span>
            <input
              name="percentOff"
              type="number"
              min={1}
              max={MAX_PROMO_PERCENT}
              required
              defaultValue={10}
            />
          </label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.promotions.startsOn}</span>
            <input name="startsOn" type="date" required defaultValue={today} />
          </label>
          <label className="admin-field">
            <span>{t.promotions.endsOn}</span>
            <input name="endsOn" type="date" required defaultValue={today} />
          </label>
        </div>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{t.promotions.city}</span>
            <select name="cityId" defaultValue="">
              <option value="">{t.promotions.allCities}</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {cityLabel(c)}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>{t.promotions.category}</span>
            <select name="categoryId" defaultValue="">
              <option value="">{t.promotions.allCategories}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {catLabel(c)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="admin-field">
          <span>{t.promotions.productSlugs}</span>
          <textarea
            name="productSlugs"
            rows={2}
            placeholder="slug-one, slug-two"
            style={{ width: "100%" }}
          />
        </label>
        <label
          className="admin-field"
          style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <input name="active" type="checkbox" defaultChecked />
          <span>{t.promotions.active}</span>
        </label>
        <button type="submit" className="admin-btn" style={{ marginTop: 12 }}>
          {t.common.add}
        </button>
      </form>

      <div style={{ display: "grid", gap: 16, marginTop: 28 }}>
        {promotions.length === 0 ? (
          <p style={{ opacity: 0.7 }}>{t.promotions.empty}</p>
        ) : (
          promotions.map((promo) => (
            <form
              key={promo.id}
              action={savePromotionAction}
              className="admin-card"
              style={{ maxWidth: 860 }}
            >
              <input type="hidden" name="id" value={promo.id} />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  marginBottom: 8,
                  flexWrap: "wrap",
                }}
              >
                <strong>
                  {promo.name} · −{promo.percentOff}%
                  {!promo.active ? ` · ${t.promotions.inactive}` : ""}
                </strong>
                <button
                  formAction={deletePromotionAction}
                  type="submit"
                  className="admin-btn secondary"
                >
                  {t.common.delete}
                </button>
              </div>
              <div className="admin-grid-2">
                <label className="admin-field">
                  <span>{t.promotions.name}</span>
                  <input name="name" required defaultValue={promo.name} />
                </label>
                <label className="admin-field">
                  <span>{t.promotions.percentOff}</span>
                  <input
                    name="percentOff"
                    type="number"
                    min={1}
                    max={MAX_PROMO_PERCENT}
                    required
                    defaultValue={promo.percentOff}
                  />
                </label>
              </div>
              <div className="admin-grid-2">
                <label className="admin-field">
                  <span>{t.promotions.startsOn}</span>
                  <input
                    name="startsOn"
                    type="date"
                    required
                    defaultValue={toYmd(promo.startsAt)}
                  />
                </label>
                <label className="admin-field">
                  <span>{t.promotions.endsOn}</span>
                  <input
                    name="endsOn"
                    type="date"
                    required
                    defaultValue={toYmd(promo.endsAt)}
                  />
                </label>
              </div>
              <div className="admin-grid-2">
                <label className="admin-field">
                  <span>{t.promotions.city}</span>
                  <select name="cityId" defaultValue={promo.cityId || ""}>
                    <option value="">{t.promotions.allCities}</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {cityLabel(c)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>{t.promotions.category}</span>
                  <select
                    name="categoryId"
                    defaultValue={promo.categoryId || ""}
                  >
                    <option value="">{t.promotions.allCategories}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {catLabel(c)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="admin-field">
                <span>{t.promotions.productSlugs}</span>
                <textarea
                  name="productSlugs"
                  rows={2}
                  defaultValue={promo.products
                    .map((p) => p.product.slug)
                    .join(", ")}
                  style={{ width: "100%" }}
                />
              </label>
              <label
                className="admin-field"
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <input
                  name="active"
                  type="checkbox"
                  defaultChecked={promo.active}
                />
                <span>{t.promotions.active}</span>
              </label>
              <button type="submit" className="admin-btn" style={{ marginTop: 12 }}>
                {t.common.update}
              </button>
            </form>
          ))
        )}
      </div>
    </AdminShell>
  );
}
