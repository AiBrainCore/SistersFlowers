"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-auth";
import { canAccessSection } from "@/lib/staff-roles";
import {
  commitB2bCsvImport,
  createB2bContact,
  previewB2bCsvImport,
  updateB2bContact,
} from "@/lib/b2b/contacts";
import { recordB2bConsent } from "@/lib/b2b/consent";
import {
  createHotelIntroDraft,
  sendB2bDraftMessage,
} from "@/lib/b2b/send";
import type {
  B2bConsentStatus,
  B2bSegment,
  B2bSourceType,
  B2bStage,
} from "@/lib/b2b/types";

async function requireB2bOwner() {
  const staff = await requireStaff({ minRole: "owner" });
  if (!canAccessSection(staff.role, "b2bContacts")) {
    redirect("/admin?denied=1");
  }
  return staff;
}

function str(form: FormData, key: string) {
  return String(form.get(key) || "").trim();
}

export async function createB2bContactAction(formData: FormData) {
  const staff = await requireB2bOwner();
  try {
    const contact = await createB2bContact({
      companyName: str(formData, "companyName"),
      email: str(formData, "email"),
      contactName: str(formData, "contactName"),
      department: str(formData, "department"),
      segment: (str(formData, "segment") || "other") as B2bSegment,
      citySlug: str(formData, "citySlug"),
      sourceType: (str(formData, "sourceType") || "manual") as B2bSourceType,
      sourceUrl: str(formData, "sourceUrl"),
      notes: str(formData, "notes"),
      firstScreening: formData.get("firstScreening") === "on",
      staffId: staff.id,
    });
    revalidatePath("/admin/b2b-contacts");
    redirect(`/admin/b2b-contacts/${contact.id}?saved=1`);
  } catch {
    redirect("/admin/b2b-contacts?error=1");
  }
}

export async function updateB2bContactAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const id = str(formData, "id");
  try {
    await updateB2bContact({
      id,
      companyName: str(formData, "companyName"),
      email: str(formData, "email"),
      contactName: str(formData, "contactName"),
      department: str(formData, "department"),
      segment: (str(formData, "segment") || "other") as B2bSegment,
      citySlug: str(formData, "citySlug"),
      sourceType: (str(formData, "sourceType") || "manual") as B2bSourceType,
      sourceUrl: str(formData, "sourceUrl"),
      notes: str(formData, "notes"),
      stage: (str(formData, "stage") || "new") as B2bStage,
      firstScreening: formData.get("firstScreening") === "on",
      staffId: staff.id,
    });
    revalidatePath(`/admin/b2b-contacts/${id}`);
    revalidatePath("/admin/b2b-contacts");
    redirect(`/admin/b2b-contacts/${id}?saved=1`);
  } catch {
    redirect(`/admin/b2b-contacts/${id}?error=1`);
  }
}

export async function updateB2bConsentAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const id = str(formData, "id");
  const status = str(formData, "consentStatus") as B2bConsentStatus;
  try {
    await recordB2bConsent({
      contactId: id,
      status,
      channel: str(formData, "channel") || "admin",
      evidence: str(formData, "evidence"),
      staffId: staff.id,
    });
    revalidatePath(`/admin/b2b-contacts/${id}`);
    redirect(`/admin/b2b-contacts/${id}?consent=1`);
  } catch {
    redirect(`/admin/b2b-contacts/${id}?error=consent`);
  }
}

export async function previewB2bCsvFromClientAction(raw: string) {
  await requireB2bOwner();
  try {
    return await previewB2bCsvImport({ raw });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "preview_failed",
    };
  }
}

export async function commitB2bCsvFromClientAction(
  raw: string,
  defaultCitySlug = "",
) {
  const staff = await requireB2bOwner();
  try {
    const result = await commitB2bCsvImport({
      raw,
      defaultCitySlug,
      staffId: staff.id,
    });
    revalidatePath("/admin/b2b-contacts");
    return {
      imported: result.imported,
      skippedDuplicate: result.skippedDuplicate,
      errors: result.errors,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "import_failed",
      imported: 0,
      skippedDuplicate: 0,
      errors: [] as Array<{ line: number; error: string }>,
    };
  }
}

export async function prepareHotelIntroAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const contactId = str(formData, "contactId");
  try {
    const draft = await createHotelIntroDraft({
      contactId,
      staffId: staff.id,
    });
    redirect(`/admin/b2b-contacts/${contactId}/compose?messageId=${draft.id}`);
  } catch {
    redirect(`/admin/b2b-contacts/${contactId}?error=draft`);
  }
}

export async function sendHotelIntroAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const contactId = str(formData, "contactId");
  const messageId = str(formData, "messageId");
  const fingerprint = str(formData, "fingerprint");
  const confirmed = formData.get("confirm") === "on";
  if (!confirmed) {
    redirect(
      `/admin/b2b-contacts/${contactId}/compose?messageId=${messageId}&error=confirm`,
    );
  }
  const result = await sendB2bDraftMessage({
    messageId,
    confirmFingerprint: fingerprint,
    staffId: staff.id,
  });
  revalidatePath(`/admin/b2b-contacts/${contactId}`);
  if (!result.ok) {
    redirect(
      `/admin/b2b-contacts/${contactId}/compose?messageId=${messageId}&error=${encodeURIComponent(String(result.reason))}`,
    );
  }
  const status = result.message.status;
  redirect(
    `/admin/b2b-contacts/${contactId}?sent=${status}`,
  );
}
