"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { IVORY_GREETING_POSTER } from "@/features/ivory/welcome-motion";
import { IvoryWelcomePortrait } from "./IvoryWelcomePortrait";

const IvoryChat = dynamic(
  () => import("./IvoryChat").then((mod) => mod.IvoryChat),
  { ssr: false },
);

export function IvoryLauncher({
  locale,
  dictionary,
}: {
  locale: Locale;
  dictionary: Dictionary;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [greetingRequested, setGreetingRequested] = useState(false);

  useEffect(() => {
    if (window.sessionStorage.getItem("sf_ivory_open") === "1") setOpen(true);
  }, []);

  function openPanel() {
    window.sessionStorage.setItem("sf_ivory_open", "1");
    setGreetingRequested(true);
    setOpen(true);
  }

  function closePanel() {
    window.sessionStorage.removeItem("sf_ivory_open");
    setGreetingRequested(false);
    setOpen(false);
  }
  const hide =
    Boolean(pathname?.includes("/assistant")) ||
    Boolean(pathname?.includes("/custom")) ||
    Boolean(pathname?.includes("/order/bill/"));

  if (hide) return null;

  return (
    <>
      <button
        type="button"
        aria-label={dictionary.ivory.open}
        onClick={openPanel}
        className="fixed right-4 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-citrus pl-2 pr-4 text-white shadow-[0_14px_32px_rgba(176,84,44,0.38)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-citrus sm:right-6"
        style={{ bottom: "max(16px, env(safe-area-inset-bottom, 0px))" }}
      >
        <Image
          src={IVORY_GREETING_POSTER}
          alt=""
          width={40}
          height={40}
          unoptimized
          className="h-10 w-10 rounded-full object-cover ring-1 ring-white/50"
        />
        <span className="text-sm tracking-[0.08em]">{dictionary.ivory.name}</span>
      </button>
      {open ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-stretch sm:justify-end">
          <button
            type="button"
            aria-label={dictionary.ivory.close}
            className="absolute inset-0 bg-forest/35"
            onClick={closePanel}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={dictionary.ivory.name}
            className="relative flex h-[min(92dvh,900px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-paper shadow-2xl sm:h-full sm:rounded-none sm:rounded-l-3xl"
          >
            <IvoryWelcomePortrait
              locale={locale}
              animate={greetingRequested && !pathname?.includes("/checkout")}
            />
            <div className="min-h-0 flex-1">
              <IvoryChat
                locale={locale}
                dictionary={dictionary}
                onClose={closePanel}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
