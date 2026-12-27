# Google Merchant geographic targeting audit

Date: 27 December 2026 (Asia/Saigon). Merchant Center account: `5905263409`.

## Permanent business constraints

- Sisters Flowers operates under one legal entity: **CÔNG TY TNHH SISTERS FLOWERS**.
- Physical stores: **Da Nang (`SF-DANANG`)** and **Da Lat (`SF-DALAT`)**.
- Target country: **Vietnam only**.
- Supported languages: **Vietnamese, English, Russian, Korean and Chinese**.
- Currency: **VND**.
- Delivery and pickup must follow existing city-specific business rules.
- Language must never determine the target country.

The evidence below was collected before the public feeds were combined. The current setup uses one combined online feed and one local inventory feed per language, each covering both cities. See [Merchant feed documentation](google-merchant-feed.md).

## Reported issue and conclusion

The owner reported that Merchant Center automatically discovered 1,679 product records. Of these, 75 Korean records were assigned to South Korea, 143 Russian records to Russia plus another country, and 12 Russian records to Ukraine. These are 230 reported records with incorrect geographic assignments. Merchant Center also showed a critical missing Korean business registration number issue.

The audit found **no implementation error that assigns products to South Korea, Russia, Ukraine, or another country outside Vietnam**. The feeds and website already specify Vietnam wherever they declare a sales, shipping, return, or store country.

[Google documents](https://support.google.com/merchants/answer/12158480?hl=en) that automatic discovery crawls the website, reads structured data, and creates products in the **Found by Google** data source. Merchant Center controls the target countries of both submitted and automatically discovered data sources. The application does not push products or country settings through a Merchant API.

The affected languages coincide with languages associated with the reported countries, so Google may have inferred countries from page language. This remains a hypothesis. The Merchant Center account was not accessible during this audit, and Google's public documentation does not specify how it chooses the initial country for automatically discovered products. Confirm the source of an affected product in Merchant Center before attributing the cause.

[Google allows](https://support.google.com/merchants/answer/160637?hl=en) any supported language to be used in any supported target country. [The Korean business registration number](https://support.google.com/merchants/answer/12565963?hl=en) is required for showing Shopping ads in South Korea. Sisters Flowers does not need to enter a Korean registration number to sell in Vietnam.

## Evidence

| Area | Result |
| --- | --- |
| Primary XML feeds | Both cities × five languages: 10 feeds, each with 1,230 items representing 578 products. All prices were VND. IDs, item groups, prices, sale prices, and availability were identical across languages within each city. Every link used the corresponding language and city. |
| Primary TSV feeds | All five Da Nang TSV feeds matched the corresponding XML feeds for IDs, prices, sale prices, availability, and links. |
| Feed country settings | Primary feeds do not contain a target-country field. Optional shipping data is hard-coded to `VN`; production currently omits this optional field because no flat shipping value is exported. |
| Local inventory | All five XML feeds contained 1,230 rows for `SF-DANANG` and 1,230 for `SF-DALAT`. IDs, prices, sale prices, and availability matched each city's primary feed. All five TSV local feeds matched. No artificial quantities were present. |
| Product and Offer structured data | Checked 37 production product-page responses, including all five languages and both store codes. Offers used VND, shipping destinations were `VN`, and return policies applied to `VN`. Store-specific pages identified the requested studio in Vietnam. |
| Other pages | Checked homepages, catalogs, delivery, contact, and workshop listing pages in all five languages. Organization and studio addresses were in Vietnam; service areas were Da Nang, Da Lat, and Vietnam. |
| `eligibleRegion` | Not emitted by the application. The offers already declare Vietnam through `shippingDetails.shippingDestination`. |
| hreflang and canonicals | Product canonicals point to the same product on `sistersflowers.vn` in the current language. hreflang values are `vi`, `en`, `ru`, `ko`, `zh-CN`, and `x-default` (Vietnamese). The production sitemap contained 3,065 URLs, 613 per language, with consistent alternates. |
| Locale mappings and routing | Language selects content and URL language. City selection uses `store_code`, `city`, or the city cookie, independently of language. |
| Other geographic metadata | Open Graph uses conventional locale tags such as `ko_KR`, `ru_RU`, and `en_US`; some WebSite and catalog structured data use equivalent language tags such as `ko-KR` and `ru-RU`. These describe language or formatting and are separate from the explicit `VN` sales and shipping fields. There is no evidence that they caused the assignments. They were preserved to avoid unnecessary SEO changes. |

The live Da Nang and Da Lat feeds retained the same IDs, prices, sale prices, and availability as the saved production snapshots from the earlier five-language release.

One difference may help explain why Google creates additional automatically discovered records: sized products use variant IDs such as `SF-0018-sm` in feeds, while the product page's structured data uses the parent SKU `SF-0018`. This could make matching harder, but it does not explain a foreign country assignment. Existing identifiers were preserved.

`src/lib/legal-seller.ts` still contains a legacy `DALAT_ORDER_SELLER` record for the former Da Lat household business. The public organization structured data identifies **CÔNG TY TNHH SISTERS FLOWERS**. This audit did not change legal, checkout, or payment records.

## Administrator instructions

Open [Merchant Center account 5905263409](https://merchants.google.com/mc/overview?a=5905263409). Menu names can vary slightly between Merchant Center interfaces.

1. **Identify the affected source.** Go to **Products → Needs attention**, open the Korean business registration number issue, and open an affected product. Record its data source, language, country or feed label, and product ID. Repeat for a Russian product assigned to Russia or Ukraine.
2. **Restrict automatically discovered products to Vietnam.** Go to **Settings → Data sources → Product sources**. In **Found by Google**, open the three-dot menu for each affected source and choose **Edit countries**. Select **Vietnam**, deselect **South Korea**, **Russia**, **Ukraine**, and every other country, then **Save**. If Vietnam is already selected, remove only the other countries.
3. **Check every submitted source.** In the same **Product sources** tab, edit the countries of each primary source for Vietnamese, English, Russian, Korean, and Chinese. Each must target only **Vietnam**, use its matching language, and retain the existing feed label. Do not change feed labels merely to correct countries; labels are used to match local inventory and campaigns.
4. **Check shipping and business information.** Go to **Settings → Shipping and returns** and keep delivery services limited to Vietnam, in VND, consistent with the existing city rules. Under **Settings → Business info**, confirm the business name **CÔNG TY TNHH SISTERS FLOWERS** and its Vietnamese address. Leave the Korean business registration number empty.
5. **Preserve local inventory.** Under **Settings → Access and services → Connected services**, confirm both Google Business Profiles remain linked. Confirm the Business Profile store codes are `SF-DANANG` and `SF-DALAT`. Keep the existing local inventory sources, with each source's language and feed label matching its primary source.
6. **If foreign countries cannot be removed.** First confirm that all five submitted primary sources and their local inventory sources are processing successfully. Then, for the affected **Found by Google** source only, use **Stop managing products** to remove those automatically discovered products from managed Shopping inventory. Google notes that basic information may still appear in organic search. **Hide all automatically found products** is broader and hides automatically found products from all Google Shopping experiences, including organic search. Do not apply either action to the submitted primary or local inventory sources.
7. **Check Google Ads if campaigns are linked.** In each Shopping or Performance Max campaign, confirm location targeting is Vietnam and review the selected products or feed labels.
8. **Verify the result.** Fetch the existing primary sources, then the local inventory sources. Check **Products → Needs attention** after 24–48 hours. Confirm that approved products remain available in Vietnam in all five languages and that both stores still have local inventory. If foreign assignments persist while every source is set only to Vietnam, contact Merchant Center support with the affected product IDs, source names, and screenshots.

Do not remove translations, block Google from crawling product pages, or add `excluded_destination` to the feeds as a remedy. These actions would affect working functionality.

## Regression coverage

- `src/lib/google-merchant/geographic-targeting.test.ts`
- `src/lib/google-merchant/local-inventory.test.ts`
- `src/lib/seo-product-meta.test.ts`

On 27 December 2026, 75 local regression tests covering Merchant feeds, SEO, legal seller information, and delivery passed, including the two new geographic targeting tests.
