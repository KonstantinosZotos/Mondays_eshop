# 0015. Stamp cards

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Next to points (ADR 0014), Mondays wants classic stamp cards: "9 coffees,
the 10th free". Several cards may run at once (coffee, sandwiches). HQ
decided:
- the reward applies automatically, with a "not now" option
- the free item earns no stamp
- stamps expire after a set number of months without a new stamp (12 by
  default)
- the reward is always a free product, never money

## Decision

**Tables, in the `loyalty` module:**
- `StampCardProgram`: the card. It sets:
  - which products and categories earn stamps, and how many per item
  - the stamps needed
  - which products and categories can be the reward, with an optional cap
  - dates
  - expiry months (empty = never)
- `StampCard`: one per customer and program, with a cached balance and the
  date of the last stamp.
- `StampTransaction`: the ledger (earn, redeem, reverse, expire, adjust).
  It uses the same pattern as points: one `_record()` function and a unique
  (card, order, kind) for earn, redeem and reverse.

**A cart is a list of single units** (`stamp_rules.Unit`). "3 × Freddo" is
three units, so one unit can be taken out once it is free.

**Discounts are applied in this order:**
1. The coupon. A free-product coupon removes its unit.
2. Every full card. Each one makes the cheapest reward unit still paid for
   free, and removes it.
3. Points, on what is left to pay.

So one unit is never free twice. The units that remain are the ones that
earn stamps.

**Reward states**, shown at checkout:

| State | Meaning |
|---|---|
| `applied` | Automatic |
| `saved` | The customer pressed "not now". The app sends `save_stamp_cards`. |
| `no_item` | The card is full, but nothing in the cart can be free |
| `blocked` | A coupon that doesn't combine with loyalty is applied. The reward waits. |

**Placing the order:**
- Each applied reward takes the card's required stamps (the card row is
  locked).
- `OrderDiscount.product` records which product was made free. Coupons
  record it too.
- A failed order gives the stamps back.

**Earning when the order is completed:** the order's units minus one unit
per discount that has a product, then counted against each running card.

**Expiry** joins points in one daily command, `manage.py expire_loyalty`
(previously `expire_points`).

## Alternatives considered

- **Adding the free item to the cart automatically:** surprising, and it
  breaks when the item has required options. The customer adds it, and
  checkout makes it free, as with free-product coupons.
- **A money reward per card:** rejected by HQ. Points already give money off.
- **Stamps that never expire:** simpler, but HQ wants inactive cards to reset.

## Consequences

- Points per item (ADR 0014) still count a unit made free. Stamps don't.
- Receipts to xqpos (step 10) can name the free item from
  `OrderDiscount.product`.
- `expire_loyalty` must run daily in production (step 12).
