# 0009. Placing orders

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Checkout turns a cart kept in the browser into an order the store prepares,
xqpos turns into a receipt, and the customer follows. It must be safe against
edited requests, double clicks and network retries, and an order must stay
exactly as it was sold, whatever changes later in the menu.

## Decision

**The server decides everything that matters.** `orders.services.order_place`
receives only what was chosen (ids, quantities, contact and address details)
and:

1. prices the cart again with `catalog.cart.quote_cart`, the same function
   that shows the cart's totals ([ADR 0005](0005-catalogue-pricing.md)),
2. checks the store is open, the minimum is reached and every item can be
   ordered,
3. checks a delivery address is inside one of the store's zones,
4. checks the payment method fits the way of ordering (cash or card on
   delivery; pay at the store for pickup).

**Snapshots.** The order copies product and option names, xqpos IDs, VAT
rates, prices, the customer's details and the delivery address. Names are
always copied in **Greek**, the stores' language (business decision): staff,
the store portal and xqpos see Greek whatever language the customer used.
Error messages at checkout are still in the customer's language, and emails
go out in it. Links to the product and option rows are kept for reports,
protected from deletion.

**Idempotency key.** The checkout page creates a random key once and sends it
with "Place order". A second request with the same key, from a double click or
a retry, returns the existing order (200) instead of creating another; a
unique constraint covers two requests arriving at the same moment.

**Order numbers from a PostgreSQL sequence** (starting at 100001): the
database hands out each number once, even under concurrent checkouts, with no
"read the last number and add one" race. Numbers may skip (a failed checkout
uses one up); they are for people to refer to orders, not for accounting,
which xqpos does.

**One transaction, then an event.** The order, its items, options and first
history entry are saved together or not at all. Only after the transaction is
committed is the `order_placed` signal sent, so emails (step 7c) and xqpos
(step 10) never react to an order that was rolled back.

**Saving the address with the order.** Logged-in customers ordering to a new
address can tick "save this address" (ticked by default); the address is added
to their account in the same transaction as the order, and not added twice.
Checkout recognises a saved address even when it is typed again in the search
(same street, number and postcode, or within 25 metres), and fills in its
floor and doorbell name.

**The order page is public but unguessable**: it is addressed by a random
UUID (`public_id`), not the short number, so guests can follow their order
without an account and nobody can browse other people's orders.

## Alternatives considered

- **Trusting the prices in the request.** Rejected: anyone can edit a request.
- **Order number = database id + 100000.** Simple, but it needs a second save
  after the insert, and it reveals how many rows the table has.
- **Preventing double orders only by disabling the button.** Helps, but
  doesn't cover network retries or two open tabs; the idempotency key does.
- **Sending emails directly inside `order_place`.** Couples orders to
  notifications and could email about an order whose transaction fails.

## Consequences

- English-speaking customers see the Greek item names on their order page and
  emails (most items have international names); English names for customers
  can be added later.
- `order_placed` listeners must be quick or hand work to background tasks
  (step 7c uses Django's Tasks framework).
- Deleting a product that appears in orders is refused; HQ deactivates it
  instead (as the database design already says).
