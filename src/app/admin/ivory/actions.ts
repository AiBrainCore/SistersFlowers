"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";
import { cleanIvoryBody } from "@/features/ivory/converse";
import { sendIvoryChannelText } from "@/features/ivory/outbound";
import { isIvoryChannel } from "@/features/ivory/types";

async function staffConversation(id: string) {
  const staff = await requireStaff({ minRole: "manager" });
  const conversation = await prisma.ivoryConversation.findFirst({
    where: { id, ...ivoryConversationWhereForCityScope(staff.cityScope) },
  });
  return { staff, conversation };
}

export async function takeIvoryConversationAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const { staff, conversation } = await staffConversation(id);
  if (!conversation) return;
  await prisma.ivoryConversation.update({
    where: { id: conversation.id },
    data: { status: "staff", assignedStaffId: staff.id },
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
    data: { status: "bot", assignedStaffId: null },
  });
  revalidatePath("/admin/ivory");
  revalidatePath(`/admin/ivory/${conversation.id}`);
}

export async function replyIvoryConversationAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const body = cleanIvoryBody(formData.get("body"));
  const { staff, conversation } = await staffConversation(id);
  if (!conversation || !body) return;

  await prisma.ivoryMessage.create({
    data: {
      conversationId: conversation.id,
      role: "staff",
      body,
      staffId: staff.id,
    },
  });
  await prisma.ivoryConversation.update({
    where: { id: conversation.id },
    data: {
      status: "staff",
      assignedStaffId: staff.id,
      lastMessageAt: new Date(),
    },
  });

  if (isIvoryChannel(conversation.channel) && conversation.channel !== "web") {
    await sendIvoryChannelText({
      channel: conversation.channel,
      externalUserId: conversation.externalUserId,
      text: body,
    });
  }

  revalidatePath("/admin/ivory");
  revalidatePath(`/admin/ivory/${conversation.id}`);
}
