import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { invoiceMessage } from "@/lib/invoices/labels";
import { TAX_CATEGORIES, TAX_TREATMENTS } from "@/lib/invoices/tax";
import {
  addSellerTaxRuleAction,
  endSellerTaxRuleAction,
  saveSellerInvoiceSettingsAction,
} from "../actions";
import s from "../invoices.module.css";

export const dynamic = "force-dynamic";

function vnDate(date: Date | null) {
  if (!date) return "";
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default async function InvoiceSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireStaff({ minRole: "owner" });
  const { locale, t } = await getAdminT();
  const c = t.invoices;
  const query = await searchParams;
  const sellers = await prisma.seller.findMany({
    include: {
      invoiceConfig: true,
      taxRules: { orderBy: [{ category: "asc" }, { validFrom: "desc" }] },
    },
    orderBy: { legalNameVi: "asc" },
  });
  const categories: Record<string, string> = {
    product: c.product,
    service: c.service,
    delivery: c.delivery,
    partner: c.partner,
  };
  const treatments: Record<string, string> = {
    vat: c.vat,
    exempt: c.exempt,
    not_subject: c.notSubject,
    direct: c.direct,
  };

  return (
    <AdminShell title={c.settings} section="invoices" hideCityBar>
      <div className={s.stack}>
        <div className={s.actions}>
          <Link className="admin-btn secondary" href="/admin/invoices">← {c.back}</Link>
        </div>
        <p className={s.muted}>{c.disabled}</p>
        {query.error ? <p className="admin-banner-err" role="alert">{invoiceMessage(query.error, t)}</p> : null}
        {query.saved ? <p className="admin-banner-ok" role="status">{c.saved}</p> : null}
        {sellers.map((seller) => {
          const config = seller.invoiceConfig;
          return (
            <section key={seller.id} className={`admin-card ${s.card}`}>
              <h2>{locale === "vi" ? seller.legalNameVi : seller.legalNameEn || seller.legalNameVi}</h2>
              <p className={s.muted}>MST {seller.taxCode} · {seller.addressVi}</p>
              <form action={saveSellerInvoiceSettingsAction} className={s.form} style={{ marginTop: 16 }}>
                <input type="hidden" name="sellerId" value={seller.id} />
                <p className={s.muted}>{c.providerHint}</p>
                <div className={s.grid}>
                  <label className="admin-field"><span>{c.provider}</span><input name="provider" defaultValue={config?.provider || ""} maxLength={200} /></label>
                  <label className="admin-field"><span>{c.account}</span><input name="externalAccount" defaultValue={config?.externalAccount || ""} maxLength={200} /></label>
                  <label className="admin-field"><span>{c.taxRegime}</span><input name="taxRegime" defaultValue={config?.taxRegime || ""} maxLength={200} /></label>
                  <label className="admin-field"><span>{c.series}</span><input name="invoiceSeries" defaultValue={config?.invoiceSeries || ""} maxLength={200} /></label>
                  <label className="admin-field"><span>{c.template}</span><input name="invoiceTemplate" defaultValue={config?.invoiceTemplate || ""} maxLength={200} /></label>
                  <label className="admin-field"><span>{c.credentialRef}</span><input name="credentialRef" defaultValue={config?.credentialRef || ""} maxLength={200} autoComplete="off" /></label>
                  <label className="admin-field"><span>{c.certificateRef}</span><input name="certificateRef" defaultValue={config?.certificateRef || ""} maxLength={200} autoComplete="off" /></label>
                </div>
                <p className={s.muted}>{c.secretHint}</p>
                <label className={s.check}>
                  <input type="checkbox" name="allowRetail" defaultChecked={config?.allowRetail ?? true} />
                  {c.allowRetail}
                </label>
                <div className={s.actions}><button type="submit" className="admin-btn">{c.saveSettings}</button></div>
              </form>

              <div className={s.compact}>
                <h3>{c.taxRules}</h3>
                <p className={s.muted}>{c.taxHint}</p>
                {seller.taxRules.length ? (
                  <ul className={s.list}>
                    {seller.taxRules.map((rule) => (
                      <li key={rule.id}>
                        <strong>{categories[rule.category] || rule.category}</strong>
                        {rule.itemSlug ? ` · ${rule.itemSlug}` : ""}
                        {" · "}{treatments[rule.treatment] || rule.treatment}
                        {rule.rateBasisPoints !== null ? ` · ${rule.rateBasisPoints / 100}%` : ""}
                        <p className={s.muted}>
                          {rule.priceMode === "exclusive" ? c.exclusive : c.inclusive}
                          {" · "}{vnDate(rule.validFrom)} → {rule.validTo ? vnDate(rule.validTo) : "…"}
                        </p>
                        <form action={endSellerTaxRuleAction} className={s.actions}>
                          <input type="hidden" name="ruleId" value={rule.id} />
                          <label className="admin-field"><span>{c.validTo}</span><input type="date" name="validTo" required /></label>
                          <button type="submit" className="admin-btn secondary" style={{ alignSelf: "end" }}>{c.endRule}</button>
                        </form>
                      </li>
                    ))}
                  </ul>
                ) : <p className={s.muted}>{c.noRules}</p>}

                <details className={s.details}>
                  <summary>{c.addRule}</summary>
                  <div className={s.body}>
                    <form action={addSellerTaxRuleAction} className={s.form}>
                      <input type="hidden" name="sellerId" value={seller.id} />
                      <div className={s.grid}>
                        <label className="admin-field">
                          <span>{c.category}</span>
                          <select name="category">{TAX_CATEGORIES.map((v) => <option key={v} value={v}>{categories[v]}</option>)}</select>
                        </label>
                        <label className="admin-field"><span>{c.itemSlug}</span><input name="itemSlug" maxLength={200} /></label>
                        <label className="admin-field">
                          <span>{c.treatment}</span>
                          <select name="treatment">{TAX_TREATMENTS.map((v) => <option key={v} value={v}>{treatments[v]}</option>)}</select>
                        </label>
                        <label className="admin-field"><span>{c.rate}</span><input type="number" name="rate" min="0" max="100" step="0.01" /></label>
                        <label className="admin-field">
                          <span>{c.priceMode}</span>
                          <select name="priceMode" defaultValue="inclusive">
                            <option value="inclusive">{c.inclusive}</option>
                            <option value="exclusive">{c.exclusive}</option>
                          </select>
                        </label>
                        <label className="admin-field"><span>{c.validFrom}</span><input type="date" name="validFrom" required /></label>
                        <label className="admin-field"><span>{c.validTo}</span><input type="date" name="validTo" /></label>
                      </div>
                      <div className={s.actions}><button type="submit" className="admin-btn">{c.addRule}</button></div>
                    </form>
                  </div>
                </details>
              </div>
            </section>
          );
        })}
      </div>
    </AdminShell>
  );
}
