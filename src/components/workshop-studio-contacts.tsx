import Image from "next/image";
import {
  STUDIO_CONTACTS,
  studioWhatsAppDigits,
  studioZaloUrl,
  type StudioContact,
} from "@/lib/studio-contacts";

function MessengerMark({ className = "h-[22px] w-[22px]" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 128 128"
      aria-hidden
      focusable="false"
    >
      <circle cx="64" cy="64" r="64" fill="#0866FF" />
      <path
        fill="#fff"
        d="M64 24c-22.1 0-40 16.5-40 36.9 0 11.6 5.7 22 14.7 28.8V104l13.5-7.4c3.7 1 7.6 1.6 11.8 1.6 22.1 0 40-16.5 40-36.9S86.1 24 64 24zm4.1 49.7-10.2-10.9-19.9 10.9 21.9-23.3 10.4 10.9 19.7-10.9-21.9 23.3z"
      />
    </svg>
  );
}

const ICONS: Record<string, string | "messenger-svg"> = {
  zalo: "/brand/social/zalo.png",
  messenger: "messenger-svg",
  whatsapp: "/brand/social/whatsapp.png",
  facebook: "/brand/social/facebook.png",
  tiktok: "/brand/social/tiktok.png",
  instagram: "/brand/social/instagram.png",
};

function Glyph({ kind }: { kind: string }) {
  const src = ICONS[kind];
  if (src === "messenger-svg") return <MessengerMark />;
  if (!src) return null;
  return (
    <Image src={src} alt="" width={22} height={22} className="h-[22px] w-[22px]" />
  );
}

export function WorkshopStudioContacts({
  citySlug,
  labels,
}: {
  citySlug: string;
  labels: {
    hint: string;
    zalo: string;
    messenger: string;
    whatsapp: string;
    facebook: string;
    tiktok: string;
    instagram: string;
    call: string;
  };
}) {
  const studio: StudioContact =
    STUDIO_CONTACTS.find((s) => s.slug === citySlug) || STUDIO_CONTACTS[0]!;
  const wa = studioWhatsAppDigits(studio);
  const links = [
    { key: "zalo", href: studioZaloUrl(studio), label: labels.zalo },
    { key: "messenger", href: studio.socials.messenger, label: labels.messenger },
    { key: "whatsapp", href: `https://wa.me/${wa}`, label: labels.whatsapp },
    { key: "facebook", href: studio.socials.facebook, label: labels.facebook },
    {
      key: "instagram",
      href: "https://www.instagram.com/sistersflowers.vn/",
      label: labels.instagram,
    },
    { key: "tiktok", href: studio.socials.tiktok, label: labels.tiktok },
  ];

  return (
    <div className="mt-4 rounded-2xl border border-forest/10 bg-cream/40 px-4 py-3">
      <p className="text-xs leading-5 text-moss">{labels.hint}</p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {studio.phones.map((phone) => (
          <li key={phone.digits}>
            <a
              href={`tel:+${phone.digits}`}
              className="inline-flex min-h-10 items-center text-sm font-medium tabular-nums text-forest hover:text-citrus"
            >
              {labels.call} {phone.display}
            </a>
          </li>
        ))}
      </ul>
      <nav
        aria-label={labels.hint}
        className="mt-2 flex flex-wrap items-center gap-2"
      >
        {links.map((item) => (
          <a
            key={item.key}
            href={item.href}
            target="_blank"
            rel="noreferrer"
            aria-label={item.label}
            title={item.label}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-forest/10 bg-white transition hover:-translate-y-0.5 hover:border-citrus/35"
          >
            <Glyph kind={item.key} />
          </a>
        ))}
      </nav>
    </div>
  );
}
