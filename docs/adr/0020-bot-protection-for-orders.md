# 0020. Protecting checkout against automated orders

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

Guests can order without an account (ADR 0009), and nothing asks for a code
before an order is placed. The load test (2026-12-06) showed what that means:
one computer placed 178 orders in a few minutes and nothing stopped it. A
script could:

- flood the stores with fake orders (the portal's alarm, wasted staff time,
  real orders buried);
- use the "we received your order" email to send mail from no-reply@ to any
  address, which would get the domain marked as spam, so real customers stop
  receiving our emails. This is the bigger risk;
- send prank deliveries (possible by hand too, as with phone orders).

Fake orders cost no money (payment is on delivery or at the store), so the
goal is to stop scripts while real customers notice nothing.

## Decision

Four layers, all in `apps/orders/protection.py` and `services.py`:

1. **Orders per hour:** at most 5 *placed* orders an hour per visitor address
   (per account when logged in), then HTTP 429 with when to try again. Unlike
   DRF's usual throttles, failed attempts (an address outside the zone, an
   item out of stock) don't count, so real customers aren't locked out while
   fixing their cart. Adjustable with `ORDER_RATE_LIMIT`.
2. **Cloudflare Turnstile:** an invisible check at checkout that a person is
   using a real browser. The page gets a token; the server confirms it with
   Cloudflare before placing the order. Chosen over Google reCAPTCHA because it
   doesn't track visitors for advertising, so it needs no cookie consent. If
   Cloudflare can't be reached, orders go through (logged): a Cloudflare outage
   shouldn't stop the café, and the other layers still apply. Without keys
   (development, tests) there is no check.
3. **A honeypot:** a form field moved off-screen. People never see it; simple
   bots fill in every field, and such orders are refused.
4. **Limits on the customer:** at most 2 orders waiting for the store's answer
   per phone number or email, and a **block list** in admin (Orders → Blocked
   customers) for phone numbers and emails that sent fake orders; they are
   asked to call the store.

The same checkout sent again (a double click, a network retry) skips layers
1-3 and gets its order back: a Turnstile token works only once.

**Counters in the database cache.** Django's default cache is per process, so
with gunicorn's 2 processes each would allow its own 5 orders. The cache is
now Django's database cache (table created by a migration), shared by every
process; allauth's login limits and the site's form limit use it too.

## Alternatives considered

- **An SMS code for every guest order.** The strongest protection, but every
  SMS costs money and it adds a step exactly at checkout. Kept for later, if
  abuse ever gets past these layers.
- **Google reCAPTCHA.** Works as well, but tracks visitors, so it would need
  cookie consent, and visitors who refuse would have no protection.
- **Requiring an account.** Fewer orders: many customers want to order once
  without signing up.

## Consequences

- Production needs a Cloudflare account (free) and a Turnstile widget for the
  order address: the site key goes into the build (`VITE_TURNSTILE_SITE_KEY`),
  the secret into the server's `.env` (`TURNSTILE_SECRET_KEY`).
- Customers behind one shared address (a mobile network can put many phones
  behind one) share the 5 an hour; at a café's volume that's acceptable.
- The privacy policy should mention that Cloudflare checks visits to checkout
  against bots (HQ's legal text; not changed by us).
- The mobile app (later) can't show Turnstile the same way; it will need its
  own check (e.g. Apple App Attest / Google Play Integrity).
- The load test switches these layers off on the test server while it runs
  (`deploy/compose.loadtest.yml`).
