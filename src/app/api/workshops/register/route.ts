import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { registerForWorkshop } from "@/lib/workshops/register";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const result = await registerForWorkshop({
      workshopId: String(body.workshopId || ""),
      sessionId: String(body.sessionId || ""),
      packageId: String(body.packageId || ""),
      locale: String(body.locale || "vi"),
      customerName: String(body.customerName || ""),
      phone: String(body.phone || ""),
      email: body.email ? String(body.email) : undefined,
      adults: Number(body.adults) || 1,
      children: Number(body.children) || 0,
      trees: Number(body.trees) || 1,
      drinkChoice: body.drinkChoice ? String(body.drinkChoice) : undefined,
      allergies: body.allergies ? String(body.allergies) : undefined,
      photoConsent: Boolean(body.photoConsent),
      preferPayment: true,
    });

    if (!result.ok) {
      return NextResponse.json(result, { status: 400 });
    }

    let trackingToken: string | null = null;
    if (result.orderId) {
      const order = await prisma.order.findUnique({
        where: { id: result.orderId },
        select: { trackingToken: true },
      });
      trackingToken = order?.trackingToken || null;
      if (!trackingToken) {
        const { makeTrackingToken } = await import("@/lib/payments/intents");
        const token = makeTrackingToken();
        await prisma.order.update({
          where: { id: result.orderId },
          data: { trackingToken: token },
        });
        trackingToken = token;
      }
    }

    return NextResponse.json({
      ok: true,
      reference: result.reference,
      orderId: result.orderId,
      holdExpiresAt: result.holdExpiresAt,
      holdMinutes: result.holdMinutes,
      payment: result.payment
        ? {
            id: result.payment.id,
            qrImageUrl: result.payment.qrImageUrl,
            reference: result.payment.reference,
            status: result.payment.status,
          }
        : null,
      paymentError: result.paymentError,
      trackingToken,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
