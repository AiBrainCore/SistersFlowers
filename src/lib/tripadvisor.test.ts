import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { locales } from "@/i18n/config";
import {
  TRIPADVISOR_ATTRACTION_URL,
  TRIPADVISOR_QR_SRC,
  isTripAdvisorSfListingUrl,
  rewriteTripAdvisorWidgetLinks,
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
      assert.match(
        src,
        /^https:\/\/www\.tripadvisor\.com\/WidgetEmbed-cdsratingsonlynarrow\?/,
      );
      assert.match(src, new RegExp(`lang=${tripAdvisorLangByLocale[locale]}`));
      assert.match(src, /locationId=34874944/);
      assert.match(src, /uniq=382/);
    }
  });

  it("points the QR asset and listing URL at Sisters Flowers", () => {
    assert.equal(TRIPADVISOR_QR_SRC, "/brand/tripadvisor-sf-qr.png");
    assert.match(TRIPADVISOR_ATTRACTION_URL, /d34874944/);
    assert.match(TRIPADVISOR_ATTRACTION_URL, /Sisters_Flowers/);
  });
});

describe("isTripAdvisorSfListingUrl", () => {
  it("accepts listing URLs and rejects tripadvisor home", () => {
    assert.equal(isTripAdvisorSfListingUrl(TRIPADVISOR_ATTRACTION_URL), true);
    assert.equal(
      isTripAdvisorSfListingUrl(
        "http://www.tripadvisor.com/Attraction_Review-g298085-d34874944-Reviews-Sisters_Flowers-Da_Nang.html",
      ),
      true,
    );
    assert.equal(isTripAdvisorSfListingUrl("https://www.tripadvisor.com/"), false);
    assert.equal(isTripAdvisorSfListingUrl("https://example.com"), false);
  });
});

describe("rewriteTripAdvisorWidgetLinks", () => {
  it("rewrites tripadvisor.com logo links to the SF Attraction URL", () => {
    type FakeAnchor = {
      attrs: Record<string, string | null>;
      getAttribute: (name: string) => string | null;
      setAttribute: (name: string, value: string) => void;
      removeAttribute: (name: string) => void;
    };

    const makeAnchor = (href: string, onclick?: string): FakeAnchor => {
      const attrs: Record<string, string | null> = {
        href,
        ...(onclick ? { onclick } : {}),
      };
      return {
        attrs,
        getAttribute: (name) =>
          Object.prototype.hasOwnProperty.call(attrs, name)
            ? attrs[name]
            : null,
        setAttribute: (name, value) => {
          attrs[name] = value;
        },
        removeAttribute: (name) => {
          attrs[name] = null;
          delete attrs[name];
        },
      };
    };

    const logo = makeAnchor("https://www.tripadvisor.com/", "ta.cds.handleTALink()");
    const name = makeAnchor(
      "http://www.tripadvisor.com/Attraction_Review-g298085-d34874944-Reviews-Sisters_Flowers-Da_Nang.html",
    );
    const other = makeAnchor("https://example.com/other");
    const anchors = [logo, name, other];

    const root = {
      querySelectorAll: (selector: string) => {
        assert.equal(selector, "a[href]");
        return anchors as unknown as NodeListOf<Element>;
      },
    };

    rewriteTripAdvisorWidgetLinks(root as unknown as ParentNode);

    assert.equal(logo.getAttribute("href"), TRIPADVISOR_ATTRACTION_URL);
    assert.equal(logo.getAttribute("target"), "_blank");
    assert.equal(logo.getAttribute("onclick"), null);
    assert.equal(name.getAttribute("href"), TRIPADVISOR_ATTRACTION_URL);
    assert.equal(other.getAttribute("href"), "https://example.com/other");
  });
});
