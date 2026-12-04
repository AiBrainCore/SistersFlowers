export function supabaseUrl() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ""
  );
}

export function supabaseAnonKey() {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    ""
  );
}

export function supabaseConfigured() {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

/**
 * Google button on the storefront — only when Supabase is up AND Google is
 * explicitly enabled (provider configured in Supabase + this flag).
 * Do not tie the button to supabaseConfigured() alone: email auth can work
 * while Google OAuth is still unset.
 */
export function googleOAuthConfigured() {
  if (!supabaseConfigured()) return false;
  const flag =
    process.env.AUTH_GOOGLE_ENABLED?.trim() ||
    process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED?.trim() ||
    "";
  return flag === "1" || /^true$/i.test(flag);
}
