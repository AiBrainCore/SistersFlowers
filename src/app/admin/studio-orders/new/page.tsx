import { redirect } from "next/navigation";

/** New order form moved to /admin/orders/new. */
export default async function LegacyNewStudioOrderRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") q.set(key, value);
  }
  const suffix = q.toString();
  redirect(suffix ? `/admin/orders/new?${suffix}` : "/admin/orders/new");
}
