# 0014. Loyalty points

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Mondays wants customers to collect points on their orders and pay with them,
next to coupons (ADR 0013) and, later, stamp cards (9c). HQ hasn't settled
the numbers yet, so every part of the scheme must be a setting in admin.

## Decision

**A `loyalty` module** with three tables:
- `PointsProgram`: the scheme. At most one can be active (a partial unique
  constraint). A migration creates it **switched off** with suggested numbers.
  Its `PointsRule` rows add points per item.
- `LoyaltyAccount`: a customer's cached balance, the date of their last
  completed order, and a random **member code** shown as a QR code. Later it
  serves the wallet card and in-store use.
- `PointsTransaction`: the **ledger**: earn, welcome, redeem, reverse, expire
  and adjust, each with its order or admin user and a note.

**The scheme, all editable in admin:**

| Setting | Suggested |
|---|---|
| points per €1 | 1 |
| points per order (fixed, whatever the total) | 0 |
| welcome bonus with the first completed order | 50 |
| the reward: "X points = €Y" (€0 = collect only) | 100 points = €5.00 (5% back) |
| use only in full steps (70, 140, 210…) | on |
| minimum points to use | 100 |
| maximum share of an order points can pay (0 = collect only) | 50% |
| expiry after N months without a completed order | 12 (empty = never) |

The reward is two numbers, "70 points = €2.00", rather than a value per
point, because real rewards rarely divide into whole cents (€2 / 70 =
€0.02857…). In full steps, points are used 70, 140, 210… at a time and the
rest stays. Without steps, any number of points can be used, each worth its
share, rounded down to the cent.

Setting the reward's value or the maximum share to 0 means customers
**collect points but can't spend them yet**: checkout and the account page
show the balance without a value, so HQ can start collecting before
deciding on rewards.

Plus any number of **points per item** rules (`PointsRule`): "10 points for
every coffee", naming products and/or categories. Points per euro, per order
and per item add up, and any can be 0. An item matching several per-item
rules gets the highest, so one coffee never counts twice. Per-item points
count every unit bought, including one made free by a coupon.

**Earning:**
- Points are earned **when an order is completed** (by staff or
  automatically), on what the customer paid for the items: subtotal minus
  item discounts, coupon or points.
- The delivery fee earns nothing, and neither does a free-delivery coupon,
  which `OrderDiscount.applies_to_delivery` marks.
- Guests earn nothing.

**Using points at checkout:**
- The quote works out the most points usable: no more than the balance, no
  more than the maximum share of the items (after a coupon), and nothing
  below the minimum.
- The customer turns them on with one switch.
- They are taken when the order is placed (the account row is locked) and
  given back automatically if the order fails.
- A coupon that doesn't combine with loyalty gives way, with a message.

**Every change goes through one function** (`services._record`). It locks the
account, adds the ledger row and updates the cached balance in the same
transaction. A unique constraint on (order, kind) means an order earns, uses
and gives back at most once, even if a signal runs twice.

**What the balance is worth** is shown as what it can be spent as now: in
full steps, 40 points at "70 = €2.00" are worth €0, with "30 more for
€2.00" instead of a misleading €1.14. The account page shows the latest 3
history lines, and the full history comes 10 per page
(`GET /api/v1/loyalty/me/history/`).

**Expiry** is a daily job (`manage.py expire_points`, now `expire_loyalty`, ADR 0015). It expires the whole
balance of customers with no completed order for N calendar months, so the
rule is easy to explain: "order at least once a year".

## Alternatives considered

- **A balance column without a ledger:** simpler, but no answer to "why do I
  have 120 points?" and no audit trail for corrections.
- **Earning when the order is placed:** points would have to be taken back
  from rejected orders, and customers would see points that later vanish.
- **Points on the delivery fee:** customers would earn more on delivery than
  on pickup for the same items.
- **Hard-coded numbers in settings:** every change of scheme would need a
  deploy. Admin lets HQ experiment.

## Consequences

- Nothing is visible to customers until HQ switches the program on in admin.
- `expire_loyalty` (ADR 0015) must be scheduled daily in production (step 12).
- A wallet card (9d) and in-store earning through xqpos (step 10) can reuse
  the member code and the ledger as they are.
