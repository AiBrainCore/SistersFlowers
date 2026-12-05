/**
 * Public seller identity for Vietnam e-commerce disclosure (Decree 52 / online.gov.vn).
 * Single source of truth for footer, terms, and policy pages.
 *
 * Known from Da Lat bank / e-invoice lines: Hộ kinh doanh Sister Flower, MST 044192008767.
 * Fill `registration` when you have the household business certificate (số / ngày / nơi cấp).
 * When the entity becomes Công ty TNHH, update this file and online.gov.vn together.
 */
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";

export type LegalSeller = {
  /** Brand shown in UI */
  tradeName: string;
  /** Registered legal name (HKD / company) */
  legalNameVi: string;
  legalNameEn: string;
  entityKind: "household" | "company";
  /** Mã số thuế */
  taxCode: string;
  /** Registered / head-office address */
  addressVi: string;
  addressEn: string;
  /** Primary complaint / contact phone (display) */
  phoneDisplay: string;
  /** Optional GPKD / enterprise registration certificate */
  registration?: {
    number: string;
    issuedOn: string;
    issuedByVi: string;
    issuedByEn: string;
  };
  /** Studio fulfilment points (not necessarily the registered HQ) */
  studios: Array<{
    slug: string;
    nameEn: string;
    nameVi: string;
    addressEn: string;
    addressVi: string;
  }>;
  /**
   * After MOIT confirms thông báo, paste the official badge HTML/src from online.gov.vn.
   * Leave empty until the blue badge is issued.
   */
  moitBadge?: {
    href: string;
    imageSrc: string;
    altEn: string;
    altVi: string;
  };
};

const dalat = STUDIO_CONTACTS.find((s) => s.slug === "dalat")!;
const danang = STUDIO_CONTACTS.find((s) => s.slug === "danang")!;

export const LEGAL_SELLER: LegalSeller = {
  tradeName: "Sisters Flowers",
  legalNameVi: "Hộ kinh doanh Sister Flower",
  legalNameEn: "Household business Sister Flower",
  entityKind: "household",
  taxCode: "044192008767",
  addressVi: dalat.addressVi,
  addressEn: dalat.addressEn,
  /** Registered HKD contact (Da Lat line) — not the Da Nang WhatsApp primary. */
  phoneDisplay: "0964 889 329",
  // registration: { number: "", issuedOn: "YYYY-MM-DD", issuedByVi: "", issuedByEn: "" },
  studios: [
    {
      slug: danang.slug,
      nameEn: danang.nameEn,
      nameVi: danang.nameVi,
      addressEn: danang.addressEn,
      addressVi: danang.addressVi,
    },
    {
      slug: dalat.slug,
      nameEn: dalat.nameEn,
      nameVi: dalat.nameVi,
      addressEn: dalat.addressEn,
      addressVi: dalat.addressVi,
    },
  ],
};

export function sellerLegalName(locale: string) {
  // EN gets the English gloss; VI + RU/KO/ZH use the official registry name
  // so Chinese/Korean SERPs don't mix "Household business…" into local copy.
  if (locale === "en") return LEGAL_SELLER.legalNameEn;
  return LEGAL_SELLER.legalNameVi;
}

export function sellerAddress(locale: string) {
  if (locale === "en") return LEGAL_SELLER.addressEn;
  return LEGAL_SELLER.addressVi;
}
