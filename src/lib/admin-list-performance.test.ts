import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "@/lib/db";
import { countApprovedReviewsForFeed } from "@/lib/google-merchant/product-reviews";
import { listAdminProducts } from "@/lib/products";
import { adminProductPage, ADMIN_PRODUCTS_PAGE_SIZE } from "@/lib/admin-product-pagination";

describe("admin list reads", () => {
  it("limits the rendered product rows and clamps bad page parameters", () => {
    assert.equal(ADMIN_PRODUCTS_PAGE_SIZE, 40);
    assert.deepEqual(adminProductPage(578, "2"), { page: 2, pages: 15, offset: 40 });
    assert.deepEqual(adminProductPage(578, "999"), { page: 15, pages: 15, offset: 560 });
    assert.deepEqual(adminProductPage(0, "-1"), { page: 1, pages: 1, offset: 0 });
    assert.deepEqual(adminProductPage(578, "junk"), { page: 1, pages: 15, offset: 0 });
  });

  it("counts feed-eligible reviews without generating the Merchant feeds", async () => {
    const reviews = prisma.productReview as unknown as {
      findMany: (args: unknown) => Promise<unknown[]>;
    };
    const products = prisma.product as unknown as {
      findMany: (args: unknown) => Promise<unknown[]>;
    };
    const originalReviews = reviews.findMany;
    const originalProducts = products.findMany;
    try {
      reviews.findMany = async (args) => {
        assert.deepEqual(args, {
          where: { status: "approved", product: { published: true } },
          select: { stars: true, body: true },
        });
        return [
          { stars: 5, body: "Lovely" },
          { stars: 1, body: "Спасибо" },
          { stars: 0, body: "Not valid" },
          { stars: 5, body: "  " },
        ];
      };
      products.findMany = async () => {
        throw new Error("Merchant feed must not be built for an admin count");
      };
      assert.equal(await countApprovedReviewsForFeed(), 2);
    } finally {
      reviews.findMany = originalReviews;
      products.findMany = originalProducts;
    }
  });

  it("reads the admin product list without attempting category backfill", async () => {
    const products = prisma.product as unknown as {
      findMany: (args: unknown) => Promise<unknown[]>;
    };
    const categories = prisma.category as unknown as {
      upsert: (args: unknown) => Promise<unknown>;
    };
    const originalProducts = products.findMany;
    const originalUpsert = categories.upsert;
    try {
      products.findMany = async () => [];
      categories.upsert = async () => {
        throw new Error("Admin product list must not write categories");
      };
      assert.deepEqual(await listAdminProducts(), []);
    } finally {
      products.findMany = originalProducts;
      categories.upsert = originalUpsert;
    }
  });
});
