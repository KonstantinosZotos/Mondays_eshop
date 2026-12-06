# 0021. Automatic discounts, and no discount on the environmental tax

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

HQ wants a permanent 10% discount on every e-shop order, shown in the cart
and at checkout, without customers typing anything; menu prices stay as they
are. Coupons (ADR 0013) could already take 10% off, but only with a code.

Some prices include the environmental tax (Περιβαλλοντικός φόρος, €0.10 per
unit, ADR 0016). It is a fee passed on, not part of the café's price, so HQ
decided discounts must not reduce it: 10% off a €2.30 Freddo is 10% of €2.20.

## Decision

**Automatic coupons.** A coupon gets an "automatic (no code)" checkbox. An
automatic coupon is applied by itself to every order that meets its
conditions; every existing coupon rule (percentage or amount, free delivery,
stores, pickup/delivery, products and categories, dates, minimum order,
guests, limits, "combine with points and stamps") still applies. A free
product can't be automatic. Its code is made up (`AUTO-…`) only to keep codes
unique; typing it does nothing, so it can't be added twice. If several
automatic coupons fit, the customer gets the biggest.

**Order of discounts:** automatic discount, coupon code, stamp card reward,
points. Each is worked out on the prices left after the ones before
(`promotions.discounts.items_after`), so a code applies on top ("10% then
20% of the rest"), a card's free coffee is worth its already-reduced price,
and together they never take more than an item costs.

**The environmental tax is never discounted** by a percentage or an amount
off, coupons with a code included. Items made free (free-product coupons,
card rewards) stay fully free, as before.

**The cart uses the checkout's calculation** (`POST /orders/quote/` without a
code) instead of the cart-only quote, so the automatic discount and a full
card's reward show in the cart too, and the cart and checkout always agree.
The cart-only endpoint stays in the API.

Orders save the automatic discount as its own line (source `automatic`, the
coupon's title) and record its use like a coupon's.

## Alternatives considered

- **Lowering every price by 10%.** No code needed, but the original price is
  lost, the discount isn't visible as one, and ending it means changing every
  price again.
- **A separate "e-shop discount" setting.** Simpler at first, but it would
  repeat what coupons already do (stores, dates, delivery/pickup...).
- **Only one discount per order (the better one).** Simpler for the margin,
  but smaller codes would become pointless; HQ chose to let codes add up.

## Consequences

- Turning the discount off, changing it or limiting it (e.g. delivery only)
  is done in admin, without code changes.
- "Combine with points and stamps" is off by default for coupons; for an
  automatic discount that should still allow a full card's free coffee, it
  must be ticked.
- The delivery minimum counts after discounts (as for coupons), so a cart
  just above a store's minimum can fall below it with the 10%.
