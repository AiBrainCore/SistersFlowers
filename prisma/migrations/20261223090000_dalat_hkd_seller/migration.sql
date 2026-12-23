-- Da Lat household seller details already exist in the previous public seller
-- record and in the verified Da Lat receiving account. Do not invent a new tax code.
UPDATE "Seller"
SET
  "legalNameVi" = 'Hộ kinh doanh Sister Flower',
  "legalNameEn" = 'Household business Sister Flower',
  "taxCode" = '044192008767',
  "addressVi" = '27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng',
  "addressEn" = '27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng',
  "phoneDisplay" = '0904 985 761',
  "email" = 'info@sistersflowers.vn',
  "verifiedAt" = COALESCE("verifiedAt", CURRENT_TIMESTAMP),
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'hkd-da-lat'
  AND ("taxCode" = '' OR "taxCode" = '044192008767');

UPDATE "PaymentAccount" AS account
SET "sellerId" = seller."id"
FROM "Seller" AS seller
WHERE seller."slug" = 'hkd-da-lat'
  AND account."sellerId" IS NULL
  AND account."citySlug" = 'dalat';
