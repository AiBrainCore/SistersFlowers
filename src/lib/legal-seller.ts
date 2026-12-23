/**
 * Public seller identity for Vietnam e-commerce disclosure (Decree 52 / online.gov.vn).
 * Single source of truth for footer, terms, and policy pages.
 *
 * Current legal seller: CÔNG TY TNHH SISTERS FLOWERS (enterprise code / MST 0402369164),
 * registered 16/12/2026. Physical studios stay separate from the registered HQ.
 *
 * Do not publish shareholder names, personal IDs, residential addresses, or capital shares.
 */
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";

export type LegalSeller = {
  /** Brand shown in UI */
  tradeName: string;
  /** Registered legal name */
  legalNameVi: string;
  legalNameEn: string;
  entityKind: "household" | "company";
  /** Mã số thuế / mã số doanh nghiệp */
  taxCode: string;
  /** Registered / head-office address */
  addressVi: string;
  addressEn: string;
  /** Primary complaint / contact phone (display) */
  phoneDisplay: string;
  email: string;
  website: string;
  /** Enterprise registration certificate (GPKD) */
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
  legalNameVi: "CÔNG TY TNHH SISTERS FLOWERS",
  legalNameEn: "CÔNG TY TNHH SISTERS FLOWERS",
  entityKind: "company",
  taxCode: "0402369164",
  addressVi:
    "53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam",
  addressEn:
    "53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam",
  phoneDisplay: "0327 453 536",
  email: "info@sistersflowers.vn",
  website: "https://sistersflowers.vn",
  registration: {
    number: "0402369164",
    issuedOn: "2026-12-16",
    issuedByVi: "Phòng Đăng ký kinh doanh, Sở Tài chính Thành phố Đà Nẵng",
    issuedByEn:
      "Business Registration Office, Da Nang Department of Finance",
  },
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

/**
 * Da Lat order seller. Distinct from the website operator (TNHH).
 * Values match the verified household seller record — do not invent others.
 */
export const DALAT_ORDER_SELLER = {
  legalNameVi: "Hộ kinh doanh Sister Flower",
  taxCode: "044192008767",
  addressVi: "27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng",
} as const;

export function sellerLegalName(locale: string) {
  if (locale === "en") return LEGAL_SELLER.legalNameEn;
  return LEGAL_SELLER.legalNameVi;
}

export function sellerAddress(_locale?: string) {
  return LEGAL_SELLER.addressVi;
}

/** Replace {legalName} {taxCode} {address} {phone} {email} {tradeName} in policy copy. */
export function fillSellerPlaceholders(text: string, locale: string) {
  return text
    .replaceAll("{legalName}", sellerLegalName(locale))
    .replaceAll("{taxCode}", LEGAL_SELLER.taxCode)
    .replaceAll("{address}", sellerAddress(locale))
    .replaceAll("{phone}", LEGAL_SELLER.phoneDisplay)
    .replaceAll("{email}", LEGAL_SELLER.email)
    .replaceAll("{tradeName}", LEGAL_SELLER.tradeName);
}
