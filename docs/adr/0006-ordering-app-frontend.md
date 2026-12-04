# 0006. Ordering app frontend architecture

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

The ordering app (order.mondayscafe.gr) is a React + TypeScript app talking to
the Django API. It must work well on phones, in Greek and English, stay in
step with the API as it changes, and later share code with an Expo mobile app.

## Decision

| Need | Choice |
|---|---|
| Pages and URLs | React Router. A store's menu has its own shareable URL: `/mondays-kallithea` |
| Data from the API | TanStack Query: caching, loading/error states, refetching (store status every minute, menu every two) |
| API types | Generated from Django's OpenAPI schema with openapi-typescript, called through openapi-fetch, in a shared package `packages/api` |
| Client state (cart) | Zustand, saved in localStorage |
| Styling | Tailwind CSS with the brand colours as theme tokens; Manrope font (readable, with Greek letters) |
| Popups | Radix UI Dialog (focus handling, Escape, screen-reader titles) |
| Translations | react-i18next; the language is also sent to the API (`Accept-Language`) |
| Tests | Vitest + Testing Library, with MSW faking the API |

**Generated API types.** `pnpm api:sync` exports the schema from Django and
regenerates the TypeScript types; both files are committed. CI regenerates
them and fails if they differ, so a backend change that breaks the frontend is
caught at build time. Output serializers mark their fields read-only, so
response fields are typed as always present.

**Money in cents.** The API sends prices as decimal strings ("3.40"). The app
converts them to integer cents before adding, avoiding floating-point errors
(0.1 + 0.2 ≠ 0.3), and formats them per language.

**Rules mirrored, not trusted.** The product popup checks the modifier rules
(required groups, maximums, nesting) with pure functions in
`features/menu/selection.ts`, the same rules as the backend's `pricing.py`.
This is for instant feedback only; the server checks and prices everything
again at checkout ([ADR 0005](0005-catalogue-pricing.md)).

**Code organised by feature** (`features/menu`, `features/stores`,
`features/cart`), with shared pieces in `components/` and `lib/`.

**Accessibility:** native radio buttons and checkboxes, labelled groups
(`fieldset`/`legend`), status messages announced to screen readers, and
button colours with enough contrast (the darker brand green under white text).

## Alternatives considered

- **Writing API types by hand.** Quick at first, but they silently drift
  from the backend.
- **Redux** for state. Much more ceremony than a cart needs; server data is
  already handled by TanStack Query.
- **A complete component library (e.g. MUI).** Faster to start, but heavier
  and harder to give the Mondays look; Radix gives the accessible behaviour
  without imposing a style.
- **Next.js.** Server rendering helps search engines, which matters for the
  marketing site, not for an ordering app behind a store choice.

## Consequences

- openapi-typescript still needs TypeScript 5's JavaScript API, which
  TypeScript 7 removed, so `packages/api` pins TypeScript 5 for the generator
  only. The apps type-check that package's code with TypeScript 7.
- After changing the API, developers run `pnpm api:sync` (CI reminds them).
- Prices shown in the browser are for display; the cart is re-priced by the
  server before ordering (cart quote endpoint in step 6b, checkout in step 7).
