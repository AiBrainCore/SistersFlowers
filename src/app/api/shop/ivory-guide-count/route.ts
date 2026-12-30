import { NextResponse } from "next/server";
import { countShopCatalog } from "@/lib/products";
import { parseCatalogSearchParams } from "@/lib/catalog-query";
import { getCityBySlug } from "@/lib/locations";
import { GUIDE_CITY } from "@/features/ivory/catalog-guide";
export async function GET(request: Request) {
  const city = await getCityBySlug(GUIDE_CITY);
  if (!city || !city.acceptsOrders) return NextResponse.json({error:"unavailable"},{status:503});
  const query = parseCatalogSearchParams(Object.fromEntries(new URL(request.url).searchParams.entries()));
  const count = await countShopCatalog({...query,cityId:city.id,citySlug:city.slug});
  return NextResponse.json({count},{headers:{"Cache-Control":"no-store"}});
}
