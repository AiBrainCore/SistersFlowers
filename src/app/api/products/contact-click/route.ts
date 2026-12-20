import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { contactChannels } from "@/lib/product-contact";
import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const allowed = new Set([PUBLIC_SITE_ORIGIN]);
  if (process.env.NODE_ENV !== "production") allowed.add(new URL(request.url).origin);
  if (!origin || !allowed.has(origin)) return new NextResponse(null, { status: 403 });
  const raw = await request.text();
  if (raw.length > 512) return new NextResponse(null, { status: 413 });
  let data: { slug?: unknown; city?: unknown; channel?: unknown };
  try { data = JSON.parse(raw); } catch { return new NextResponse(null, { status: 400 }); }
  if (!data || typeof data !== "object") return new NextResponse(null, { status: 400 });
  const { slug, city, channel } = data;
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,150}$/.test(slug) ||
      (city !== "danang" && city !== "dalat") || typeof channel !== "string" ||
      !(channel === "call" || contactChannels.some((c) => c === channel))) {
    return new NextResponse(null, { status: 400 });
  }
  const product = await prisma.product.findFirst({ where: { slug, published: true }, select: { id: true } });
  if (!product) return new NextResponse(null, { status: 404 });
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const key = { productSlug: slug, citySlug: city, channel, day };
  await prisma.productContactClick.upsert({
    where: { productSlug_citySlug_channel_day: key }, create: { ...key, count: 1 },
    update: { count: { increment: 1 } },
  });
  return new NextResponse(null, { status: 204 });
}
