import { renderHotelIntroVi } from "@/lib/b2b/template-hotel-intro";
import {
  HOTEL_INTRO_TEMPLATE_KEY,
  HOTEL_INTRO_TEMPLATE_VERSION,
} from "@/lib/b2b/types";

export type B2bTemplateRenderInput = {
  companyName: string;
  toEmail: string;
  useCidAssets?: boolean;
};

export type B2bTemplateDefinition = {
  key: string;
  version: number;
  locale: string;
  nameEn: string;
  /** advertising campaign vs one-off individual outreach */
  purpose: "advertising" | "individual";
  /** Segments this template is intended for (extension point). */
  segments: string[];
  render: (input: B2bTemplateRenderInput) => {
    subject: string;
    html: string;
    text: string;
    templateKey: string;
    templateVersion: number;
    fromEmail: string;
    replyToEmail: string;
    fingerprint: string;
  };
};

/**
 * Versioned template registry — do not hardcode only hotel-intro in campaign code.
 * Approved hotel-intro-vi v1 wording/design must not change without owner approval.
 */
export const B2B_TEMPLATES: B2bTemplateDefinition[] = [
  {
    key: HOTEL_INTRO_TEMPLATE_KEY,
    version: HOTEL_INTRO_TEMPLATE_VERSION,
    locale: "vi",
    nameEn: "Hotel intro (Vietnamese) v1",
    purpose: "advertising",
    segments: ["hotel", "resort", "apartment"],
    render: renderHotelIntroVi,
  },
];

export function getB2bTemplate(key: string, version: number) {
  return (
    B2B_TEMPLATES.find((t) => t.key === key && t.version === version) || null
  );
}

export function listB2bTemplates() {
  return B2B_TEMPLATES.map(({ render: _omitRender, ...meta }) => {
    void _omitRender;
    return meta;
  });
}

export function renderB2bTemplate(
  key: string,
  version: number,
  input: B2bTemplateRenderInput,
) {
  const tpl = getB2bTemplate(key, version);
  if (!tpl) throw new Error("unsupported_template");
  return tpl.render(input);
}
