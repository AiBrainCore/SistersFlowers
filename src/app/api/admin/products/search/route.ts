import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/admin-auth";
import { canAccessSection } from "@/lib/staff-roles";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const staff = await getStaffSession();
  if (!staff || !canAccessSection(staff.role, "orders")) {
    return NextResponse.json({ ok: false, error: "auth" }, { status: 401 });
  }

  const query = new URL(req.url).searchParams.get("q")?.trim() || "";
  if (query.length < 2) {
    return NextResponse.json({ ok: true, products: [] });
  }

  const products = await prisma.product.findMany({
    where: {
      published: true,
      OR: [
        { sku: { contains: query, mode: "insensitive" } },
        { slug: { contains: query, mode: "insensitive" } },
        { nameVi: { contains: query, mode: "insensitive" } },
        { nameEn: { contains: query, mode: "insensitive" } },
        { nameRu: { contains: query, mode: "insensitive" } },
        { nameKo: { contains: query, mode: "insensitive" } },
        { nameZh: { contains: query, mode: "insensitive" } },
      ],
    },
    select: {
      slug: true,
      sku: true,
      nameVi: true,
      nameEn: true,
      nameRu: true,
      nameKo: true,
      nameZh: true,
      image: true,
      price: true,
    },
    orderBy: [{ sortOrder: "asc" }, { nameVi: "asc" }],
    take: 8,
  });

  return NextResponse.json({ ok: true, products });
}
