import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { contactReportCopy } from "@/lib/product-contact-report-copy";
import { prisma } from "@/lib/db";

function reportStart() { return new Date(Date.now() - 29 * 86400000); }
export async function ProductContactReport({ locale, city }: { locale: Locale; city?: string }) {
  const c = contactReportCopy[locale];
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(reportStart());
  const rows = await prisma.productContactClick.groupBy({
    by: ["productSlug", "citySlug", "channel"],
    where: { day: { gte: day }, ...(city === "danang" || city === "dalat" ? { citySlug: city } : {}) },
    _sum: { count: true }, orderBy: { _sum: { count: "desc" } }, take: 100,
  });
  return <section className="admin-card" style={{ marginTop: 16, padding: 16, overflowX: "auto" }}>
    <h2>{c.title}</h2><p>{c.note}</p>
    <table className="admin-table">
      <thead><tr><th>{c.product}</th><th>{c.city}</th><th>{c.channel}</th><th>{c.count}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={JSON.stringify([r.productSlug, r.citySlug, r.channel])}>
        <td><Link href={`/${locale}/shop/${encodeURIComponent(r.productSlug)}`}>{r.productSlug}</Link></td>
        <td>{r.citySlug}</td><td>{r.channel}</td><td>{r._sum.count ?? 0}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}
