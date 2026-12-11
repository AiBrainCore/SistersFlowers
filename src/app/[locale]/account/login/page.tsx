import { notFound } from "next/navigation";
import { AccountAuthForm } from "@/components/account-auth-form";
import { AccountShell } from "@/components/account-shell";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { safeAuthNextPath } from "@/lib/auth-next-path";
import { getActiveCity } from "@/lib/locations";
import { googleOAuthConfigured } from "@/lib/supabase/env";
import { zaloConfigured } from "@/lib/zalo-oauth";

export default async function AccountLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const { error, next } = await searchParams;
  const city = await getActiveCity();
  const dictionary = getDictionary(raw, city.nameEn);

  return (
    <AccountShell>
      <AccountAuthForm
        locale={raw}
        dictionary={dictionary}
        mode="login"
        errorCode={error}
        nextPath={safeAuthNextPath(next, raw)}
        googleEnabled={googleOAuthConfigured()}
        zaloEnabled={zaloConfigured()}
      />
    </AccountShell>
  );
}
