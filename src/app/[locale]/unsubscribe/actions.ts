"use server";

import {
  suppressEmail,
  verifyUnsubscribeToken,
} from "@/lib/mail/unsubscribe";

export async function confirmUnsubscribeAction(formData: FormData) {
  const token = String(formData.get("token") || "");
  const email = verifyUnsubscribeToken(token);
  if (!email) return { ok: false as const };
  await suppressEmail(email, "unsubscribe_confirm");
  return { ok: true as const, email };
}
