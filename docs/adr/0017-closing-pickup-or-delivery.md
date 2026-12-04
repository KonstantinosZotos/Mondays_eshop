# 0017. Stores can close pickup or delivery

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Sometimes a store can't do one kind of order for a while: no courier today
(delivery), or the counter is too busy for pickups. Staff can already **pause**
online orders, but a pause stops everything and ends by itself, at the latest
at closing time. The store needs to stop just one option, for as long as
needed.

The `Store` model already had `offers_pickup` and `offers_delivery`, and the
cart already refused an order for an option that was off. Only HQ could change
them, in Django admin. When delivery was off, a customer at that store's
address was told "we don't deliver to this address", which wasn't true.

HQ decided:
- a closed option **stays closed until someone opens it again** (pauses
  already cover short, timed stops)
- **every staff member** of the store can do it, like pausing

## Decision

**Same fields, two ways to change them.** Staff use the portal, HQ uses admin,
and both change `offers_pickup` / `offers_delivery`. With one source of truth,
the two can never disagree.

**Portal:**
- `POST /api/v1/portal/stores/<slug>/fulfilment/` with `{"delivery": false}`,
  `{"pickup": true}` or both. Same access rule as pausing (`access.store_for`).
- The header has "Παράδοση: ανοιχτή" and "Παραλαβή: ανοιχτή". Closing asks
  first, so a stray tap does nothing. While an option is closed, the header
  shows a red "⛔ Παράδοση κλειστή · Άνοιγμα" because nothing reopens it
  automatically.
- Orders already placed are not affected.

**Customers:**
- **Both closed:** the store's status is `paused` (open, but no online orders),
  so the existing banner and the disabled order buttons apply.
- **One closed:** the menu shows "Η παράδοση είναι προσωρινά κλειστή. Μπορείτε
  να παραγγείλετε για παραλαβή." (or the other way round).
- **Delivery check:** it still returns the area's store when its delivery is
  off, with `delivers: false`. The site says "Το Monday's Καλλιθέα δεν κάνει
  παράδοση αυτή τη στιγμή" and offers pickup from that store. If delivery zones
  ever overlap, a store with delivery on wins over a closer one with it off.
- **Pickup list:** a store with pickup closed stays in the list, greyed out
  with "Παραλαβή κλειστή", so customers aren't sent to a farther store without
  knowing why.
- **Cart and checkout:** the server still refuses the order
  (`fulfilment_unavailable`), and both pages now say which option is closed.

## Consequences

- No new database fields. The only migration updates the admin help texts.
- The meaning of `offers_*` widens from "the store offers this" to "the store
  offers this right now". For Monday's that's the same thing: every store does
  both.
- Nothing reminds staff to reopen except the red label. If it's ever
  forgotten, an automatic reopen at the next opening is a small change in
  `store_set_fulfilment` and the status check.
