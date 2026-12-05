# 0018. The marketing site: pre-rendered React pages

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

mondayscafe.gr (WordPress) is being replaced. The new site must:
- be found on Google, in Greek and English
- look like the approved design: page colours that change per section,
  kinetic type, and an interactive WebGL hero
- show live facts from our system: stores and whether they are open, popular
  products and prices, how the loyalty schemes work
- send visitors to the ordering app, which is a separate app (order.mondayscafe.gr)
- be edited in code (HQ decided against a CMS)

## Decision

**A third web app, `frontend/apps/site`, using React Router in framework mode with
pre-rendering** (`ssr: false` + `prerender` in `react-router.config.ts`):
- Every page is rendered to an HTML file at build time, once per language.
  Search engines and link previews get the full content without running
  JavaScript, and the page shows before the JavaScript loads. React then takes
  over for the animations.
- No Node server in production: the output (`build/client`) is static files,
  served by the same web server as the rest.
- It is React and TypeScript like the other apps, and reuses `@mondays/api` and
  `@mondays/web`. Astro or plain HTML would have meant a second way of working.

**Languages:** Greek at `/…`, English at `/en/…`, with the same paths in both.
`src/lib/paths.ts` lists the pages; `routes.ts` and the pre-render step build
both languages from that list. Every page has `hreflang` links to its other
language, and Greek is `x-default`.

**Data:** route `loader`s run at build time against `API_URL`. Stores come from
`/stores/`, the favourites are each category's best sellers from the biggest
menu, and the loyalty schemes come from a new public endpoint,
`/loyalty/program/`. So "Ο 7ος ΚΑΦΕΣ ΚΕΡΝΑΕΙ" follows the stamp card set in
admin: 6 stamps fill the card, so the 7th coffee is free.
- Store status changes through the day, so the page asks `/api/v1/stores/` again
  after loading. Everything else is as fresh as the last build.
- If the API is unreachable, the build fails rather than publishing empty
  pages. CI builds with `SITE_SAMPLE_DATA=1`, which uses sample data.
- Moving between pages, React Router asks for `<page>.data`. Loaders read the
  language with `langOfRequest()`, which removes that ending first.

**Texts** live in `src/content/*.ts`, one object per language, so wording
changes don't touch layout. Two markers style single words: `*word*` gives the
green italic serif, `_word_` gives the hand-lettered LORE font.

**Design pieces:**
- `effects/coffeeReveal.ts`: the hero (three.js). The pointer's trail reveals
  the cup photo under the shop photo, with a see-through coffee-bean halftone.
  It is loaded after the page shows, stops when off screen, and stays still
  with "reduce motion" on.
- `effects/motion.ts` and `homeMotion.ts`: Lenis smooth scrolling and GSAP
  ScrollTrigger (marquees, the scribble, words lighting up, the pinned
  favourites, stamps). Each page's animations run in a `gsap.context`, undone
  when leaving the page. The section colour triggers are created last, because
  ScrollTrigger measures in creation order and the pinned section adds length.
- `styles/site.css`: Tailwind tokens for the brand, plus plain CSS for the
  signature pieces.

**Fonts:** Fira Sans Extra Condensed and Noto Serif Display (both have Greek)
and Manrope are self-hosted through Fontsource, so there are no requests to
Google. LORE, the logo font, has only Latin letters, so it is used for brand
words alone. Its files carry no licence text, so they stay out of git
(`.gitignore`) until HQ confirms the web licence. Without them the browser
falls back to a marker-style font.

**Links into the ordering app:** `VITE_ORDER_URL`. The app's start page accepts
`?tab=pickup|delivery`, so the two order buttons open the right tab.

**The pages (11b):** Αρχική, Σχετικά, Καταστήματα plus one page per store
(`/stores/<slug>`, pre-rendered for every store the API lists), Rewards,
Franchise, Gallery, Επικοινωνία and the three legal pages.
- **Store pages:** weekly hours, with today marked in the browser, since the
  page was built on another day. They carry schema.org `CafeOrCoffeeShop` data
  (address, coordinates, phone, hours), which Google uses for the map and hours
  in its results.
- **Rewards page:** explains the schemes set in admin, sharing its wording with
  the home page (`lib/loyalty.ts`). Nothing is promised when no scheme runs.
- **Gallery:** the photos are managed in admin. A new backend module,
  `website`, holds `GalleryPhoto`: photos are made web-sized with a thumbnail
  on save, and served by the public `/website/gallery/`. The 25 photos of the
  old gallery were imported with `manage.py import_gallery`. They live in
  media storage, not in git. The gallery was moved here from 11c, to avoid
  building it twice.
- **Gallery videos:** an item may carry an MP4 next to its photo, which becomes
  the cover. The grid marks it with ▶ and the lightbox plays it with controls,
  inline on iPhone (`playsInline`). Only MP4 (H.264) is accepted, the one format
  every browser plays, and the upload is checked by its contents. We don't
  convert videos on the server: that would need ffmpeg and a background job for
  a few clips a year.
- Safari and iPhones only play video from a server that answers "range
  requests" (sending part of a file). Django's development file view doesn't,
  so `apps/core/media.py` replaces it while `DEBUG` is on. In production the web
  server serves `/media/` and does this itself.
- **Legal texts:** the old site's documents are kept word for word as
  Markdown in `src/content/legal/` and drawn by a small renderer. Two links that
  pointed to other websites were fixed: "Πολιτική Cookies" in the privacy
  statement went to eurobank.gr, and "εδώ" in the cookie policy went to dpa.gr.
  The documents exist in Greek only; the English pages say so and show the
  Greek text, the one that applies. Translating them is for a lawyer.
- **Texts reused from the old site:** About and Franchise. The English versions
  are new translations.

**Forms and favourites (11c):**
- **Contact and franchise forms** post to `/website/inquiries/`. Each message
  is saved first (admin: Website → Messages from the site, where HQ ticks
  "handled" and keeps notes), then the worker emails it to `CONTACT_EMAILS`
  or `FRANCHISE_EMAILS`, with Reply-To set to the visitor, so replying to
  the email answers them. Saving first means a mail server problem loses
  nothing.
- No confirmation email goes to the visitor: a form that emails any address
  typed into it can be used to send spam to strangers.
- **Spam protection without a CAPTCHA** (which would load Google or
  Cloudflare code and need cookie consent): a hidden "website" field that only
  robots fill (they get a normal "sent" answer, and nothing is saved), and at
  most 10 sends an hour per address (DRF throttling). The form checks empty
  fields itself, so people don't use up attempts on typos.
- The endpoint has no login and so no CSRF check: there is no account for a
  forged request to act as.
- **Favourites:** HQ picks and orders them in admin (Website → Home page
  favourites). `/website/featured/` gives only the product ids; prices and
  photos come from the menus, so the site never shows a price no store
  charges. With none picked, the site shows each category's best sellers, as
  before. Like prices, they change on the next build.

**Analytics, cookies, search engines and old addresses (11d):**
- **Google Analytics only with consent.** Nothing from Google loads until the
  visitor accepts (`lib/consent.ts`). The banner doesn't block the page;
  "Accept all" and "Reject" look the same and sit side by side, as the Greek
  data protection authority asks, and "Settings" offers each category. The
  choice is kept in localStorage for 12 months and can be changed from the
  footer's "Cookie settings". Google's Consent Mode signals are sent with it.
- The IDs are build settings, set only for production builds so test visits
  don't count: `VITE_GA_ID` (the old site's GA4 property, `G-H9FEG6CR1T`, so
  the visitor history continues) and `VITE_GOOGLE_ADS_ID`. With neither, the
  site sets no cookies and shows no banner.
- **Google Ads is off at launch** (decided 2026-12-05): HQ runs no ads now, and
  asking consent for unused advertising cookies would collect data for
  nothing. When a campaign starts, set `VITE_GOOGLE_ADS_ID=AW-10826333614` (the
  old site's Ads account) and rebuild: the banner gains the "Advertising"
  category and the cookie list `_gcl_au`, with no code change.
- **The real cookie list** is added under the cookie policy's general text,
  built from the same settings, so it lists exactly what the build can set.
- **Search engines:** `/sitemap.xml` (every page in both languages, with
  their hreflang pairs) and `/robots.txt` are written by the build, as
  pre-rendered resource routes. The home page carries schema.org
  `Organization` data (logo, social profiles, phone).
- **Old WordPress addresses** (`lib/redirects.ts`): real pages get a 301 to
  their new address (Google moves their ranking), the shop and account pages
  go to the ordering app, and the theme's demo posts, categories and tags get
  410 ("gone"), so Google drops them. The build writes the rules for nginx to
  `build/redirects.nginx.conf` (outside the public files), tested on a real
  nginx with the %-encoded Greek addresses. The not-found page checks the same
  list, in case a server lacks the rules.

## Consequences

- New prices or products appear on the site after a rebuild. Store status is
  live. Step 12 can rebuild on a schedule or when admin saves.
- The production web server must route `/api/` on mondayscafe.gr to Django
  (for live store status) and send unknown paths to `__spa-fallback.html`.
- It must also accept uploads of up to 100 MB in admin (nginx:
  `client_max_body_size 100m`), or gallery videos can't be uploaded.
- Behind nginx, `NUM_PROXIES=1` must be set, so the hourly limit counts the
  visitor's address and not nginx's (or one a visitor made up). The limit is
  counted in Django's cache, which is per process until step 12 sets up a
  shared one; with a few processes the real limit is a few times higher.
- Large libraries (three.js, GSAP, Lenis) load only on the site, and three.js
  only after the page appears.
- The production nginx must `include` `build/redirects.nginx.conf` in the
  site's `server` block, and the production build must set `VITE_GA_ID`
  (and `VITE_GOOGLE_ADS_ID` if Ads are used).
- After launch, the sitemap should be submitted in Google Search Console, and
  the GA4 property's "enhanced measurement" left on: it counts the page
  changes inside the site.
- The cookie policy's own text (from the old site) is general and unchanged;
  a lawyer may want to align it with the list now shown under it.
