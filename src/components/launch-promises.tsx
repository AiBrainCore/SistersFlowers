import type { Dictionary } from "@/i18n/dictionaries";
import { Reveal } from "@/components/reveal";
import {
  IconBloom,
  IconGlobe,
  IconHeart,
  IconTruck,
} from "@/components/nav-icons";

type PromiseItem = {
  title: string;
  body: string;
  icon: "photo" | "sameDay" | "chat";
};

function PromiseIcon({ kind }: { kind: PromiseItem["icon"] }) {
  const className = "h-5 w-5 text-citrus sm:h-6 sm:w-6";
  if (kind === "photo") return <IconBloom className={className} />;
  if (kind === "sameDay") return <IconTruck className={className} />;
  return <IconHeart className={className} />;
}

export function LaunchPromises({
  items,
  className = "",
}: {
  items: PromiseItem[];
  className?: string;
}) {
  return (
    <div
      className={`grid gap-3 sm:grid-cols-3 sm:gap-4 ${className}`.trim()}
      role="list"
    >
      {items.map((item, index) => (
        <Reveal key={item.title} delay={index as 0 | 1 | 2}>
          <div
            role="listitem"
            className="glass flex h-full flex-col gap-2.5 rounded-2xl border border-citrus/15 px-4 py-3.5 shadow-[0_12px_32px_rgba(44,41,38,0.07)] sm:gap-3 sm:px-5 sm:py-4"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream/90 ring-1 ring-citrus/25 sm:h-11 sm:w-11">
                <PromiseIcon kind={item.icon} />
              </span>
              <h3 className="serif min-w-0 flex-1 text-lg leading-snug text-forest sm:text-xl">
                {item.title}
              </h3>
            </div>
            <p className="text-sm leading-6 text-moss">{item.body}</p>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

export function HomeServiceBenefits({ dictionary }: { dictionary: Dictionary }) {
  const t = dictionary.home;
  const items = [
    { title: t.promisePhotoTitle, body: t.promisePhotoBody, Icon: IconBloom },
    { title: t.promiseSameDayTitle, body: t.promiseSameDayBody, Icon: IconTruck },
    { title: t.promiseOverseasTitle, body: t.promiseOverseasBody, Icon: IconGlobe },
  ];
  return (
    <div className="mx-auto max-w-[75rem] px-4 pb-4 sm:px-5 sm:pb-7">
      <ul className="flex snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain border-t border-forest/15 py-3.5 md:grid md:grid-cols-3">
        {items.map(({ title, body, Icon }) => (
          <li key={title} className="flex w-[13rem] shrink-0 snap-start items-start gap-2.5 md:w-auto md:min-w-0">
            <Icon className="mt-0.5 size-5 shrink-0 text-citrus" />
            <div className="min-w-0">
              <h3 className="text-sm leading-snug font-semibold text-forest">{title}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-moss">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function deliveryLaunchPromises(dictionary: Dictionary): PromiseItem[] {
  const t = dictionary.delivery;
  return [
    { title: t.promisePhotoTitle, body: t.promisePhotoBody, icon: "photo" },
    { title: t.promiseSlaTitle, body: t.promiseSlaBody, icon: "sameDay" },
    { title: t.promisePayTitle, body: t.promisePayBody, icon: "chat" },
  ];
}
