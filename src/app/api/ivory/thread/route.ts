import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  IVORY_COOKIE,
  listIvoryMessages,
  newIvoryVisitorId,
} from "@/features/ivory/converse";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function cookieOptions() {
  return {
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  };
}

export async function GET() {
  const jar = await cookies();
  let visitorId = jar.get(IVORY_COOKIE)?.value?.trim() || "";
  if (!visitorId || visitorId.length > 80) visitorId = newIvoryVisitorId();

  const conversation = await prisma.ivoryConversation.findUnique({
    where: {
      channel_externalUserId: {
        channel: "web",
        externalUserId: visitorId,
      },
    },
  });
  const messages = conversation ? await listIvoryMessages(conversation.id) : [];
  const response = NextResponse.json({
    status: conversation?.status || "bot",
    messages: messages.map((message) => ({
      id: message.id,
      role: message.role,
      body: message.body,
      payload: message.payload,
      createdAt: message.createdAt.toISOString(),
    })),
  });
  response.cookies.set(IVORY_COOKIE, visitorId, cookieOptions());
  return response;
}
