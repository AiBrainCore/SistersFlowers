"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireB2bOwner } from "@/lib/b2b/auth";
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
import {
  addCampaignRecipients,
  approveB2bCampaign,
  cancelB2bCampaign,
  createB2bCampaign,
  listCampaignEligibleContactIds,
  pauseB2bCampaign,
  startB2bCampaign,
} from "@/lib/b2b/campaigns";
import { setB2bEmergencyStop } from "@/lib/b2b/control";
import { setContactInterests } from "@/lib/b2b/interests";
import { processB2bSendQueue } from "@/lib/b2b/queue";
import {
  isB2bConsentStatus,
  isB2bInterestKey,
  isB2bSegment,
  isB2bSourceType,
  isB2bStage,
  type B2bConsentStatus,
  type B2bInterestKey,
  type B2bSegment,
  type B2bSourceType,
  type B2bStage,
} from "@/lib/b2b/types";
import { prisma } from "@/lib/db";

function str(form: FormData, key: string) {
  return String(form.get(key) || "").trim();
}

export async function createB2bContactAction(formData: FormData) {
  const staff = await requireB2bOwner();
  try {
    const segmentRaw = str(formData, "segment") || "other";
    const sourceRaw = str(formData, "sourceType") || "manual";
    const contact = await createB2bContact({
      companyName: str(formData, "companyName"),
      email: str(formData, "email"),
      contactName: str(formData, "contactName"),
      department: str(formData, "department"),
      segment: (isB2bSegment(segmentRaw) ? segmentRaw : "other") as B2bSegment,
      citySlug: str(formData, "citySlug"),
      sourceType: (isB2bSourceType(sourceRaw)
        ? sourceRaw
        : "manual") as B2bSourceType,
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
    const segmentRaw = str(formData, "segment") || "other";
    const sourceRaw = str(formData, "sourceType") || "manual";
    const stageRaw = str(formData, "stage") || "new";
    if (!isB2bSegment(segmentRaw) || !isB2bSourceType(sourceRaw) || !isB2bStage(stageRaw)) {
      redirect(`/admin/b2b-contacts/${id}?error=1`);
    }
    await updateB2bContact({
      id,
      companyName: str(formData, "companyName"),
      email: str(formData, "email"),
      contactName: str(formData, "contactName"),
      department: str(formData, "department"),
      segment: segmentRaw,
      citySlug: str(formData, "citySlug"),
      sourceType: sourceRaw,
      sourceUrl: str(formData, "sourceUrl"),
      notes: str(formData, "notes"),
      stage: stageRaw as B2bStage,
      firstScreening: formData.get("firstScreening") === "on",
      staffId: staff.id,
    });
    const interests = formData
      .getAll("interests")
      .map((v) => String(v))
      .filter(isB2bInterestKey) as B2bInterestKey[];
    await setContactInterests({ contactId: id, interests });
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
  const statusRaw = str(formData, "consentStatus");
  if (!isB2bConsentStatus(statusRaw)) {
    redirect(`/admin/b2b-contacts/${id}?error=consent`);
  }
  try {
    await recordB2bConsent({
      contactId: id,
      status: statusRaw as B2bConsentStatus,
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
  redirect(`/admin/b2b-contacts/${contactId}?sent=${result.message.status}`);
}

export async function markB2bRepliedAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const contactId = str(formData, "contactId");
  const messageId = str(formData, "messageId");
  await prisma.b2bMessage.updateMany({
    where: { id: messageId, contactId },
    data: { repliedAt: new Date() },
  });
  revalidatePath(`/admin/b2b-contacts/${contactId}`);
  redirect(`/admin/b2b-contacts/${contactId}?replied=1`);
}

export async function setEmergencyStopAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const stop = str(formData, "stop") === "1";
  await setB2bEmergencyStop({
    stop,
    reason: str(formData, "reason"),
    staffId: staff.id,
  });
  revalidatePath("/admin/b2b-contacts");
  revalidatePath("/admin/b2b-contacts/campaigns");
  redirect("/admin/b2b-contacts/campaigns?stop=1");
}

export async function createCampaignAction(formData: FormData) {
  const staff = await requireB2bOwner();
  try {
    const campaign = await createB2bCampaign({
      name: str(formData, "name"),
      intervalSeconds: Number(str(formData, "intervalSeconds") || "120"),
      dailyLimit: Number(str(formData, "dailyLimit") || "40"),
      segmentFilter: str(formData, "segmentFilter"),
      notes: str(formData, "notes"),
      staffId: staff.id,
    });
    const ids = await listCampaignEligibleContactIds({
      segment: str(formData, "segmentFilter") || undefined,
    });
    if (ids.length) {
      await addCampaignRecipients({
        campaignId: campaign.id,
        contactIds: ids,
        staffId: staff.id,
      });
    }
    redirect(`/admin/b2b-contacts/campaigns/${campaign.id}`);
  } catch {
    redirect("/admin/b2b-contacts/campaigns?error=1");
  }
}

export async function approveCampaignAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const id = str(formData, "campaignId");
  try {
    await approveB2bCampaign({ campaignId: id, staffId: staff.id });
    redirect(`/admin/b2b-contacts/campaigns/${id}?approved=1`);
  } catch (error) {
    redirect(
      `/admin/b2b-contacts/campaigns/${id}?error=${encodeURIComponent(
        error instanceof Error ? error.message : "approve_failed",
      )}`,
    );
  }
}

export async function startCampaignAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const id = str(formData, "campaignId");
  try {
    await startB2bCampaign({
      campaignId: id,
      staffId: staff.id,
      confirmApprovalFingerprint: str(formData, "approvalFingerprint"),
    });
    redirect(`/admin/b2b-contacts/campaigns/${id}?started=1`);
  } catch (error) {
    redirect(
      `/admin/b2b-contacts/campaigns/${id}?error=${encodeURIComponent(
        error instanceof Error ? error.message : "start_failed",
      )}`,
    );
  }
}

export async function pauseCampaignAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const id = str(formData, "campaignId");
  try {
    await pauseB2bCampaign(id, staff.id);
    redirect(`/admin/b2b-contacts/campaigns/${id}?paused=1`);
  } catch {
    redirect(`/admin/b2b-contacts/campaigns/${id}?error=pause`);
  }
}

export async function cancelCampaignAction(formData: FormData) {
  const staff = await requireB2bOwner();
  const id = str(formData, "campaignId");
  try {
    await cancelB2bCampaign(id, staff.id);
    redirect(`/admin/b2b-contacts/campaigns/${id}?cancelled=1`);
  } catch {
    redirect(`/admin/b2b-contacts/campaigns/${id}?error=cancel`);
  }
}

export async function drainB2bQueueAction() {
  await requireB2bOwner();
  // Local owner drain: mock only (never opens SMTP from this button).
  const result = await processB2bSendQueue(10, { forceMock: true });
  revalidatePath("/admin/b2b-contacts/campaigns");
  redirect(
    `/admin/b2b-contacts/campaigns?drained=${result.count}`,
  );
}
