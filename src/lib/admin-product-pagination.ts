export const ADMIN_PRODUCTS_PAGE_SIZE = 40;

export function adminProductPage(total: number, rawPage?: string) {
  const pages = Math.max(1, Math.ceil(total / ADMIN_PRODUCTS_PAGE_SIZE));
  const requested = Number(rawPage);
  const page = Number.isSafeInteger(requested) && requested > 0
    ? Math.min(requested, pages)
    : 1;
  return {
    page,
    pages,
    offset: (page - 1) * ADMIN_PRODUCTS_PAGE_SIZE,
  };
}
