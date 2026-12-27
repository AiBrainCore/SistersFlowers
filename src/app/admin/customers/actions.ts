"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import {
  CrmError,
  linkCustomerOrder,
  searchCustomerOptions,
} from "@/lib/customer-crm";

const str = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

export async function searchCustomersAction(query: string) {
  const staff = await requireStaff({ minRole: "florist" });
  const customers = await searchCustomerOptions(
    staff,
    typeof query === "string" ? query : "",
  );
  return customers.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    registered: Boolean(c.authUserId),
  }));
}

export async function linkCustomerOrderAction(form: FormData) {
  const staff = await requireStaff({ minRole: "manager" });
  const params = new URLSearchParams();
  const view = str(form, "view");
  params.set("view", view === "suggested" ? "suggested" : "unlinked");
  for (const key of ["q", "page"]) {
    const value = str(form, key);
    if (value) params.set(key, value.slice(0, 120));
  }
  let result: { orderId: string; customerId: string } | undefined;
  try {
    const mode = str(form, "mode");
    if (mode !== "existing" && mode !== "new" && mode !== "suggested") {
      throw new CrmError("not_found");
    }
    result = await linkCustomerOrder(staff, {
      orderId: str(form, "orderId"),
      mode,
      customerId: str(form, "customerId"),
      name: str(form, "name"),
      phone: str(form, "phone"),
      email: str(form, "email"),
    });
  } catch (error) {
    if (!(error instanceof CrmError)) {
      console.error("[customers] linking failed", error instanceof Error ? error.name : "unknown");
    }
    params.set("error", error instanceof CrmError ? error.code : "genericError");
  }
  if (result) {
    params.set("linked", result.customerId);
    revalidatePath("/admin/customers");
    revalidatePath(`/admin/customers/${result.customerId}`);
    revalidatePath(`/admin/orders/${result.orderId}`);
  }
  redirect(`/admin/customers?${params.toString()}`);
}
