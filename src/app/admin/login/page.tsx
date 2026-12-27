import { loginAction } from "@/app/admin/actions";
import {
  ensureBootstrapOwner,
  isAdminAuthenticated,
} from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { AdminLangSwitch } from "@/components/admin-lang-switch";
import { PasswordField } from "@/components/admin/password-field";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { INTERNAL_ANALYTICS_COOKIE } from "@/lib/gtm";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await ensureBootstrapOwner();
  if (await isAdminAuthenticated()) {
    redirect("/admin");
  }
  const { error } = await searchParams;
  const { locale, t } = await getAdminT();
  const internalDevice = (await cookies()).get(INTERNAL_ANALYTICS_COOKIE)?.value === "1";

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
      }}
    >
      <div className="admin-card" style={{ width: "100%", maxWidth: 400 }}>
        <p
          style={{
            letterSpacing: "0.2em",
            textTransform: "uppercase",
            fontSize: 11,
          }}
        >
          Sisters Flowers
        </p>
        <h1 style={{ fontFamily: "serif", fontSize: 36, margin: "8px 0 20px" }}>
          {t.login.title}
        </h1>
        {error ? (
          <p style={{ color: "#8b3a3a", fontSize: 14, marginBottom: 12 }}>
            {t.login.wrong}
          </p>
        ) : null}
        {/* Language switch must stay outside the login <form> — nested forms
            break the DOM and cause React hydration error #418 in production. */}
        <div style={{ marginBottom: 16 }}>
          <AdminLangSwitch locale={locale} />
        </div>
        <form action={loginAction}>
          <label className="admin-field">
            <span>{t.login.email}</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="username"
              autoFocus
            />
          </label>
          <PasswordField
            name="password"
            label={t.login.password}
            required
            autoComplete="current-password"
          />
          <label style={{ display: "flex", alignItems: "start", gap: 8, fontSize: 13, marginBottom: 16 }}>
            <input type="checkbox" name="internalAnalytics" defaultChecked={internalDevice} />
            <span>{t.login.internalAnalytics}</span>
          </label>
          <button type="submit" className="admin-btn">
            {t.login.enter}
          </button>
          <p
            style={{
              marginTop: 12,
              fontSize: 12,
              opacity: 0.65,
              lineHeight: 1.45,
            }}
          >
            {t.login.hint}
          </p>
        </form>
      </div>
    </div>
  );
}
