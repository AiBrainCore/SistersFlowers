import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { getContactSettings } from "@/lib/product-contact-settings";
import { settingsCopy } from "@/lib/product-contact-settings-copy";
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import { saveProductContactSettings } from "./actions";

export const dynamic = "force-dynamic";
export default async function ProductContactsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireStaff({ minRole: "owner" });
  const { locale } = await getAdminT();
  const c = settingsCopy[locale];
  const query = await searchParams;
  const settings = await Promise.all(STUDIO_CONTACTS.map((s) => getContactSettings(s.slug)));
  return <AdminShell title={c.title} minRole="owner">
    {query.error ? <p role="alert">{c.invalid}</p> : null}
    {query.saved ? <p role="status">{c.saved}</p> : null}
    {settings.map((s) => <form key={s.citySlug} action={saveProductContactSettings} className="admin-card" style={{ padding: 16, marginBottom: 16 }}>
      <h2>{STUDIO_CONTACTS.find((x) => x.slug === s.citySlug)?.nameVi}</h2>
      <input type="hidden" name="citySlug" value={s.citySlug} />
      {([
        ["zaloUrl", "Zalo", s.zaloUrl], ["messengerUrl", "Messenger", s.messengerUrl],
        ["whatsappDigits", "WhatsApp", s.whatsappDigits], ["phoneDigits", c.phone, s.phoneDigits],
      ] as const).map(([key, label, val]) => <label className="admin-field" key={key}>
        <span>{label}</span><input name={key} defaultValue={val} required maxLength={200} />
      </label>)}
      <button className="admin-btn" type="submit">{c.save}</button>
    </form>)}
  </AdminShell>;
}
