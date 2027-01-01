import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { ProductForm } from "@/app/admin/products/product-form";
import { CatalogAiPanel, ProductFormError } from "@/app/admin/products/catalog-ai-panel";
import { prisma } from "@/lib/db";
import { buildFormSnapshot } from "@/lib/catalog-ai/lifecycle";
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
    returnPage?: string;
    error?: string;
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
  const aiState = await prisma.catalogAiState.findUnique({ where: { productId: id }, select: { mode: true } });
  const aiSnapshot = aiState?.mode === "full" ? JSON.stringify(buildFormSnapshot(product, attributes)) : undefined;

  return (
    <AdminShell title={t.products.editTitle} section="products">
      <ProductFormError t={t} error={sp.error} />
      <CatalogAiPanel productId={id} locked={Boolean(product.contentLocked)} t={t} locale={locale} />
      <ProductForm
        aiSnapshot={aiSnapshot}
        product={product}
        t={t}
        locale={locale}
        categories={categories}
        cities={cities}
        attributes={attributes}
        returnQ={sp.returnQ || ""}
        returnStatus={sp.returnStatus || "all"}
        returnType={sp.returnType || "all"}
        returnPage={sp.returnPage || ""}
      />
    </AdminShell>
  );
}
