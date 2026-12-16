import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { locales } from "@/i18n/config";
import {
  tripAdvisorLangByLocale,
  tripAdvisorWidgetEmbedSrc,
} from "@/lib/tripadvisor";

describe("tripadvisor widget locale mapping", () => {
  it("maps all five storefront locales to TripAdvisor lang codes", () => {
    assert.equal(tripAdvisorLangByLocale.vi, "vi_VN");
    assert.equal(tripAdvisorLangByLocale.en, "en_US");
    assert.equal(tripAdvisorLangByLocale.ru, "ru_RU");
    assert.equal(tripAdvisorLangByLocale.ko, "ko_KR");
    assert.equal(tripAdvisorLangByLocale.zh, "zh_CN");
  });

  it("embeds the active lang in the WidgetEmbed URL", () => {
    for (const locale of locales) {
      const src = tripAdvisorWidgetEmbedSrc(locale);
      assert.match(src, /^https:\/\/www\.tripadvisor\.com\/WidgetEmbed-cdsratingsonlynarrow\?/);
      assert.match(src, new RegExp(`lang=${tripAdvisorLangByLocale[locale]}`));
      assert.match(src, /locationId=34874944/);
      assert.match(src, /uniq=382/);
    }
  });
});
