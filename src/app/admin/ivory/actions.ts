"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";
import { cleanIvoryBody } from "@/features/ivory/converse";
import { sendIvoryChannelText, sendIvoryMessengerStaffText } from "@/features/ivory/outbound";
import { isIvoryChannel, isIvoryCity } from "@/features/ivory/types";
import { requestIvoryHandoff } from "@/features/ivory/converse";
import { resolveStaffDelivery, staffDeliveryPayload } from "@/features/ivory/staff-delivery";

async function staffConversation(id: string) {
  const staff = await requireStaff({ minRole: "manager" });
  const conversation = await prisma.ivoryConversation.findFirst({
    where: { id, ...ivoryConversationWhereForCityScope(staff.cityScope) },
  });
  return { staff, conversation };
}

export async function assignIvoryCityAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const city = String(formData.get("city") || "");
  const { staff, conversation } = await staffConversation(id);
  if (!conversation || staff.cityScope !== "both" || !isIvoryCity(city) || (conversation.channel === "messenger" && city !== "danang")) return;
  if (conversation.status === "waiting_staff" || conversation.status === "staff") {
    await prisma.ivoryConversation.update({
      where: { id: conversation.id },
      data: { citySlug: city },
    });
  } else {
    await requestIvoryHandoff(conversation.id, city);
  }
  revalidatePath("/admin/ivory");
  revalidatePath(`/admin/ivory/${conversation.id}`);
}

export async function takeIvoryConversationAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const { staff, conversation } = await staffConversation(id);
  if (!conversation) return;
  await prisma.ivoryConversation.update({
    where: { id: conversation.id },
    data: { status: "staff", assignedStaffId: staff.id, nightStaffRequestedAt:null },
  });
  revalidatePath("/admin/ivory");
  revalidatePath(`/admin/ivory/${conversation.id}`);
}

export async function closeIvoryConversationAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const { conversation } = await staffConversation(id);
  if (!conversation) return;
  await prisma.ivoryConversation.update({
    where: { id: conversation.id },
    data: { status: "closed", assignedStaffId: null, nightStaffRequestedAt:null },
  });
  revalidatePath("/admin/ivory");
  revalidatePath(`/admin/ivory/${conversation.id}`);
}

export async function releaseIvoryConversationAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const { conversation } = await staffConversation(id);
  if (!conversation) return;
  await prisma.ivoryConversation.update({
    where: { id: conversation.id },
    data: { status: "bot", assignedStaffId: null, nightStaffRequestedAt:null },
  });
  revalidatePath("/admin/ivory");
  revalidatePath(`/admin/ivory/${conversation.id}`);
}

export async function replyIvoryConversationAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const body = cleanIvoryBody(formData.get("body"));
  const { staff, conversation } = await staffConversation(id);
  if (!conversation || !body || (conversation.channel === "messenger" && conversation.citySlug !== "danang")) return;

  const isMessenger = conversation.channel === "messenger";
  const message = await prisma.ivoryMessage.create({
    data: {
      conversationId: conversation.id,
      role: "staff",
      body,
      staffId: staff.id,
      ...(isMessenger ? {payload:staffDeliveryPayload("pending")} : {}),
    },
  });
  await prisma.ivoryConversation.update({
    where: { id: conversation.id },
    data: {
      status: "staff",
      assignedStaffId: staff.id,
      nightStaffRequestedAt:null,
      lastMessageAt: new Date(),
    },
  });

  if (isMessenger) {
    const status = await resolveStaffDelivery(() => sendIvoryMessengerStaffText(conversation.externalUserId,body));
    await prisma.ivoryMessage.update({where:{id:message.id},data:{payload:staffDeliveryPayload(status)}});
  } else if (isIvoryChannel(conversation.channel) && conversation.channel !== "web") {
    await sendIvoryChannelText({
      channel: conversation.channel,
      externalUserId: conversation.externalUserId,
      text: body,
    });
  }

  revalidatePath("/admin/ivory");
  revalidatePath(`/admin/ivory/${conversation.id}`);
}

/** Florist-assisted reward: manager manually quotes the discounted flower lines,
 * then records the actual Da Nang Facebook order. Never change an existing payment. */
export async function redeemFlowerRushAction(formData:FormData){
  const id=String(formData.get("id")||"");
  const rewardId=String(formData.get("rewardId")||"");
  const orderReference=String(formData.get("orderReference")||"").trim().slice(0,80);
  const {staff,conversation}=await staffConversation(id);
  if(!conversation||conversation.channel!=="messenger"||conversation.citySlug!=="danang"||!orderReference||formData.get("confirmed")!=="on")return;
  const {recordRushRedemption}=await import("@/features/ivory/flower-rush-server");
  const ok=await recordRushRedemption({conversationId:id,rewardId,orderReference,staffId:staff.id,originalSubtotalVnd:Number(formData.get("originalSubtotalVnd"))});
  const {redirect}=await import("next/navigation");
  revalidatePath("/admin/ivory/"+id);
  redirect("/admin/ivory/"+id+"?rush="+(ok?"redeemed":"rejected"));
}

export async function saveIvoryServiceHoursAction(form:FormData) {
  const staff=await requireStaff({minRole:"manager"});
  if(staff.cityScope!=="danang" && staff.cityScope!=="both")return;
  const {validServiceHours}=await import("@/features/ivory/service-hours");
  const {redirect}=await import("next/navigation");
  const data={
    enabled:form.get("enabled")==="on",
    opensAt:String(form.get("opensAt") || ""),
    closesAt:String(form.get("closesAt") || ""),
    simpleMinutes:Number(form.get("simpleMinutes")),
    mediumMinutes:Number(form.get("mediumMinutes")),
    complexMinutes:Number(form.get("complexMinutes")),
    deliveryMinutes:Number(form.get("deliveryMinutes")),
  };
  if(!validServiceHours(data))redirect("/admin/ivory?hours=invalid");
  await prisma.ivoryServiceSettings.upsert({where:{id:"danang"},create:{id:"danang",...data},update:data});
  revalidatePath("/admin/ivory");
  redirect("/admin/ivory?hours=saved");
}
