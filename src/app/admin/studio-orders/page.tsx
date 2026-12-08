import { redirect } from "next/navigation";

/** Day board removed — all order work lives under /admin/orders. */
export default function LegacyStudioOrdersRedirect() {
  redirect("/admin/orders");
}
