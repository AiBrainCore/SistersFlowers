import assert from "node:assert/strict";
import { test } from "node:test";
import {
  catalogImageForOrderItem,
  resolveOrderItemImage,
} from "./order-item-image";

const catalog = [
  {
    slug: "bouquet-img-0001",
    sku: "SF-0001",
    nameVi: "Bó hoa hồng đỏ",
    nameEn: "Red rose bouquet",
    image: "/catalog/red.webp",
  },
  {
    slug: "bouquet-img-0002",
    sku: "SF-0002",
    nameVi: "Bó hoa hồng đỏ",
    nameEn: "Another red rose",
    image: "/catalog/red-2.webp",
  },
];

test("prefers the stored order image and item media", () => {
  assert.equal(
    resolveOrderItemImage({ image: "/orders/photo.jpg", media: [{ url: "/orders/other.jpg", sortOrder: 0 }] }),
    "/orders/photo.jpg",
  );
  assert.equal(
    resolveOrderItemImage({ image: "", media: [{ url: "/orders/other.jpg", sortOrder: 1 }, { url: "/orders/first.jpg", sortOrder: 0 }] }),
    "/orders/first.jpg",
  );
});

test("uses a catalog image only for an exact unique product match", () => {
  assert.equal(
    catalogImageForOrderItem({ slug: "bouquet-img-0001", name: "Bó tone xanh" }, catalog),
    "/catalog/red.webp",
  );
  assert.equal(
    catalogImageForOrderItem({ slug: "studio-line-1", name: "Bó hoa hồng đỏ" }, catalog),
    "",
  );
  assert.equal(
    catalogImageForOrderItem({ slug: "studio-line-1", name: "Red rose bouquet" }, catalog),
    "/catalog/red.webp",
  );
  assert.equal(
    catalogImageForOrderItem(
      { slug: "studio-line-1", name: "Букет красных роз" },
      [{ ...catalog[0]!, nameRu: "Букет красных роз" }],
    ),
    "/catalog/red.webp",
  );
});
