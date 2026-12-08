import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { ProductForm } from "@/app/admin/products/product-form";
import { getProductById } from "@/lib/products";
import { getAdminT } from "@/lib/admin-locale";
import { listActiveCategories } from "@/lib/categories";
import { listActiveAttributes } from "@/lib/catalog-attributes";
import { listCitiesForPricing } from "@/lib/product-city";

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{
    returnQ?: string;
    returnStatus?: string;
    returnType?: string;
  }>;
}) {
  const { id } = await params;
  const sp = (await searchParams) || {};
  const [product, { locale, t }, categories, cities, attributes] =
    await Promise.all([
      getProductById(id),
      getAdminT(),
      listActiveCategories(),
      listCitiesForPricing(),
      listActiveAttributes(),
    ]);
  if (!product) notFound();

  return (
    <AdminShell title={t.products.editTitle} section="products">
      <ProductForm
        product={product}
        t={t}
        locale={locale}
        categories={categories}
        cities={cities}
        attributes={attributes}
        returnQ={sp.returnQ || ""}
        returnStatus={sp.returnStatus || "all"}
        returnType={sp.returnType || "all"}
      />
    </AdminShell>
  );
}
