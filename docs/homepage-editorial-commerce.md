# Homepage Editorial Commerce

The localized homepage reads the selected delivery city and resolves the Hero on the server. `Editorial Split` is the default layout; `Full-width Campaign` and `Modern Minimal` use the same picture, overlay, copy and CTA contract. The first slide title is the single H1 and later slide titles are H2. Built-in copy names the selected city.

## Publishing

The network owner can open **Hero & Campaigns** in the content section of the admin. This edits the shared homepage, so city managers and other city-scoped staff do not have write access. Campaign scope and schedules are independent of admin's current city view.

1. Select the Hero template and whether desktop rotation is enabled.
2. Add a campaign with a desktop image and, optionally, a separate mobile crop. Provide copy in all five languages and a storefront path without a language prefix (for example `/shop?category=birthday`). The page adds the active language prefix automatically.
3. Use **All**, **Da Nang**, or **Da Lat** to choose where the campaign is eligible, and a lower position to display it earlier. Set dates in Vietnam time; the start is inclusive and the end is exclusive. Blank dates have no limit. Inactive, future and expired campaigns are not presented to visitors.
4. Preview the saved campaign at desktop and mobile widths in the editor. Activate it when ready. Changes and scheduling take effect on the next server render, including a city switch. An already-open tab is not polled to check campaign dates.

The built-in Christmas creative keeps the existing translations and product link. It appears in the homepage Hero from December 1 through December 25 (Vietnam dates) unless switched off or replaced by an eligible campaign linking to the same product. The homepage no longer displays a second Christmas block. The independent shop-page promo and its dismiss behavior are outside the homepage change.

## Holiday banners and pages

`src/lib/holidays.ts` holds the calendar and curated products; copy lives in `src/i18n/holidays/`. Each page has one canonical URL per city (`/holidays/<slug>?city=danang|dalat`); the bare URL follows the visitor's city and defaults to Da Nang.

- Up to four holiday banners appear within 100 days of the date and disappear after the day ends in Vietnam. A custom campaign linking to `/holidays/<slug>` replaces the built-in banner.
- Lunar dates come from `TET_DATES` (through 2029).
- An admin promotion on these products shows the second price on cards and banners automatically.
- An optional dated `offer` on a holiday adds a custom message. Products in an active category `holiday-<slug>` lead that page.

## Loading and interaction

- The first slide is server-rendered, and its optimized source is preloaded with the same responsive candidates rendered in its `<picture>`. Desktop/mobile preload media queries are mutually exclusive. Inactive slides have no initial image request; images are attached as the carousel needs them.
- Native horizontal scrolling is preserved. Next/previous buttons and keyboard navigation complement swipe. Desktop auto-rotation is opt-in; it waits for page load and pauses while interacting, while the tab is hidden, or when reduced motion is requested. There is no carousel library or periodic backend request.
- Occasions remain server-rendered links from the existing category source. The homepage uses a compact benefits rail; the delivery page still uses its existing cards.
- No migration or backfill is required for catalog or order data. The additive Hero migration creates empty settings and campaign tables; if no campaign or holiday is eligible, three distinct evergreen slides are shown.
