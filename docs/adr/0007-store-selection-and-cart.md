# 0007. Store selection, address search and the cart

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Before seeing a menu, customers choose delivery (to an address) or pickup
(from a store). The address must be precise enough to match a delivery zone
and for a courier to find. The cart lives in the browser, but its totals must
be the server's prices, and it must survive switching stores.

## Decision

**Address search with Google Places (Places API (New))**, behind a module of
our own (`apps/order/src/lib/places.ts`) that exposes only "search" and
"pick". The rest of the app doesn't depend on Google, tests replace the module
with a fake, and without a key the app still works (pickup only).

- One *session token* per search: Google charges once per picked address
  instead of per keystroke.
- Results are limited to Greece and biased towards Athens.
- Delivery requires an address with a street number.
- Google's attribution ("Google Maps") is shown under the suggestions.
- The browser key is restricted to our domains and to two APIs; the
  development key lives in `.env.local`, never in git.

**The choice is remembered** (delivery address or pickup store) in the
browser, so returning customers go straight to their store's menu. Visitors
arriving by a shared menu link are asked, but can browse first.

**Cart quote endpoint** (`POST /api/v1/stores/{slug}/cart/quote/`): the browser
sends only ids and quantities; the server prices each line with the same
functions checkout will use ([ADR 0005](0005-catalogue-pricing.md)), adds the
delivery fee and reports problems (below minimum, store closed, items that
can't be ordered). A line that can't be ordered is flagged with a reason
instead of failing the whole cart. The endpoint is public and needs no login
cookie, so it needs no CSRF token.

**Switching store keeps the cart.** The new store's quote flags anything it
doesn't sell, and the customer removes it, rather than losing the whole cart.

## Alternatives considered

- **Google's ready-made autocomplete widget.** Less code, but harder to style
  and to make fully accessible in Greek and English; our own combobox follows
  the WAI-ARIA pattern.
- **Calling Places from the backend.** Hides the key, but adds latency and a
  proxy to maintain; a referrer-restricted browser key is Google's intended
  use for websites.
- **Calculating totals in the browser only.** Instant, but could drift from
  the server's prices; the browser's own prices are shown only while the
  server's answer loads.
- **Emptying the cart when the store changes.** Simpler, but customers lose
  everything when they correct their address.

## Consequences

- Address search costs money per picked address (within Google's free monthly
  allowance at current volumes); a billing budget alert is set.
- Each cart change triggers a quote request (small, and cached by TanStack
  Query for identical carts).
- Checkout (step 7) re-runs the quote before creating the order, and checks
  the delivery address against the zones again.
