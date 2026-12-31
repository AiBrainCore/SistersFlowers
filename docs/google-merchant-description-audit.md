# Merchant description audit

Date: 31 December 2026. This audit reads the live Merchant feeds. It does not change product rows, IDs, prices, or photos.

The Google export named in the request was not available in this workspace, so the 1,713 CSV rows could not be matched one by one. The live feeds currently contain 578 offers in each of `vi`, `en`, `ru`, `ko`, and `zh`, 2,890 offers in total. The 18-row gap between a Merchant screen count of 1,731 and a CSV of 1,713 remains unverified until that export is available.

## What the live descriptions already contain

English feed descriptions already include the stored flower, colour, and occasion words for the products that have those facts. A shorter description is not the same as a missing fact.

| Gap | Products | Notes |
| --- | --- | --- |
| No flower detail | SF-3937 | The bouquet has a pink colour and packaging, but no stored flower. The generator does not infer roses from the name. |
| No flower detail, and flowers are not expected | SF-0391, SF-XMAS-TREE | Succulent and Christmas tree. |
| No colour | SF-XMAS-TREE | Left empty. |
| No packaging detail | 91 products | No packaging sentence is invented. |
| No size | baskets and stands | Only bouquets and the Christmas tree use the size ladder. |

Russian descriptions use grammatical flower forms such as `гортензий`, while `product_detail` uses `гортензии`. The fact is present even when the two strings differ.

The Merchant issue counts supplied with the request are uneven by language: EN 516, ZH 478, RU 368, KO 300, VI 51. That pattern fits Google failing to recognise some descriptions, especially outside Vietnamese. Row-level confirmation still needs the missing CSV.

## Proposed generator change

The feed description stays generated from confirmed facts. It does not read staff blurbs, so locked storefront copy is unchanged.

The new text names the arrangement, size when the offer has one, flowers, colours, packaging, and occasions. It does not add unverified words such as elegant, fresh, or beautiful.

Example for SF-1044, which currently says `A flower basket of roses in red. Suitable for a birthday.`:

- EN: This flower basket is made with roses in red. It is suitable for a birthday.
- VI: Giỏ hoa được kết từ hoa hồng, với tông đỏ. Đây là lựa chọn phù hợp cho sinh nhật.

The planned five-language file is `gmc-description-plan.csv`. The product gap list is `gmc-description-audit.csv`.
