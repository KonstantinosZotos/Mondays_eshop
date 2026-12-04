# 0013. Coupons

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

HQ wants coupon codes for marketing: percentage or fixed discounts, free
delivery and free products, with dates, minimums and limits, created in
Django admin. Points and stamp cards (9b, 9c) come next and must fit the same
checkout.

## Decision

**A `promotions` module** with the tables planned in the database design
(section 7):
- `Coupon`: the code, a title shown to customers (Greek and English), the
  type and its value, the conditions and the limits.
- `CouponRedemption`: one per order, saved in the same transaction as the
  order.

**The discount maths is a pure function** (`promotions/discounts.py`): no
database, so every rule has a small test.

| Type | Discount |
|---|---|
| Percentage | % of the matching items, rounded half up to the cent, with an optional cap |
| Fixed amount | the amount, never more than the matching items cost |
| Free delivery | the delivery fee |
| Free product | the cheapest matching unit in the cart, with its options, optionally capped ("a free coffee up to €4.50") |

"Matching items" means the coupon's products and categories, or the whole
cart when none are chosen. A free-product coupon names several products
and/or whole categories ("any coffee"); admin requires at least one, so
"anything free" can't happen by mistake.

**Checking happens in a fixed order**, each failure with a code and a message
in the customer's language: exists and active, dates, store, delivery or
pickup, login (guests only if allowed), total uses, uses per customer (by
account, or by email for guests), first order only, the coupon's minimum, and
finally whether anything in the cart qualifies.

**One checkout quote for the app and for checkout.**
- `orders/quote.py` combines the cart quote with the coupon, and
  `POST /api/v1/orders/quote/` serves it to the checkout page.
- `order_place()` calls the same function, so the price shown is the price
  charged.
- Discounts on items count against the delivery minimum (the minimum must
  still be met after the discount). Free delivery lowers only the fee.

**Placing the order locks the coupon row** (`select_for_update`) while its
uses are counted again. Two customers taking the last use at the same moment
can't both get it: the second checkout fails with "used up" and nothing is
saved.

**A failed order gives the use back.** `promotions` listens to the order's
status signal (as `notifications` does): rejected, not responded or
cancelled orders make their redemption void.

**Snapshots in Greek.** The order keeps an `OrderDiscount` row (code,
description in Greek, amount), so the portal, the kitchen ticket and xqpos
see Greek. The customer's pages and emails show "Coupon SUMMER10" in their
own language.

**Coupon links.**
- `?coupon=CODE` on any page saves the code on the device (localStorage) and
  removes it from the address bar.
- The cart shows "the coupon will be applied at checkout", and the checkout
  applies it automatically.
- The app sends a code with the order only after the quote accepted it, so a
  bad code never blocks the order.

## Alternatives considered

- **Coupon field in the menu's cart** (catalog quote): it would make the
  catalog depend on promotions. Checkout is where the orders module already
  brings modules together.
- **Counting uses without a lock:** simpler, but the last use could be given
  twice under load.
- **Deleting the use when an order fails:** loses the history. Marking it void
  keeps it for reports.

## Consequences

- Module dependencies: `orders` calls `promotions` at checkout, and
  `promotions` points at `orders.Order` (the redemption's order) and listens
  to its signals.
- Receipts sent to xqpos (step 10) must split each discount across the order's
  VAT rates.
- Per-customer limits for guests are checked at checkout (the quote doesn't
  know their email yet), so a guest may see the discount in the summary and
  then a "you have already used this coupon" error when placing the order.
