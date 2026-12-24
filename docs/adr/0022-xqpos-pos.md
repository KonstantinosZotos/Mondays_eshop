# 0022. Sending accepted orders to the xqpos POS; automatic acceptance

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Each store has an xqpos POS (cash register, kitchen tickets, receipts). Until
now staff typed every online order into it by hand. xqpos offers the EDS API
(v06, `https://api.xqpos.io/eds/06/?<endpoint>`), with one pair of keys
(X4ID + APIKEY) per store. The useful endpoints: `calc` (price an order,
nothing saved), `send` (save it in the POS), `load` (find an order by its id
or by our reference), `void`.

What tests with `calc` showed (2026-12-07):

- Our own price per product (`v`) is accepted, so prices, offers and options
  stay the site's. A `total` lower than xqpos's sum adds a discount line; a
  higher one is refused. But a real `send` with a lower total was refused
  (`#1040 discount method "site_discount" undefined`, first test at Tavros,
  2026-12-07), even though that discount exists in the POS.
- xqpos adds the €0.10 environmental tax by itself, per unit, to the products
  it marks as taxed. The site's "environmental tax" ticks were aligned with
  xqpos (unticked for Frozen ×4, Monday's 750ml and the flavoured chocolates).
- Text lines (`{"kind": "M", "name": …}`) print on the ticket; they must be
  sent as real UTF-8, not `\u` escapes.
- Products sold in sizes (coffees, juices: parent items with "dimensions" in
  the ΜΕΛΗ export) are refused without a size, and no way of sending the size
  worked (`#1080 item … child -> [] undefined`). Asked xqpos support; their
  example (2026-12-24): the parent code in `id` and the size's child code in
  `di` (`{"kind": "I", "id": "FC005", "q": "1", "di": "000064", "v": "2.00"}`).
  xqpos then adds the size's name under the product itself.

HQ decided: an order goes to the POS **when the store accepts it**; a store
can also choose to **accept new orders automatically** with its default
time; options go as text (the price is already ours).

## Decision

**When.** A new `xqpos` module listens to `order_status_changed`: when an
order becomes accepted and its store is ticked "send orders to xqpos"
(admin), a `PosOrder` row is created and the worker sends it
(`send?exit`). Accepting never waits for xqpos. Stores start unticked, so
the code can be deployed and switched on per store after a test order.

**What.** `payload.order_payload()`: `ref` = our order number; `DELI` /
`AWAY`; customer as `custid` = `WEB<phone>`, name, phone; the address with
GPS point, floor and doorbell; each product with its xqpos code (the order's
`product_sku`), quantity and our unit price minus the environmental tax if
the price includes it, **less its share of the discounts** (shared over
the units in proportion to price, leftover cents to single units, a line
split in two when a cent doesn't divide over its quantity), so the lines add
up exactly and xqpos adds no discount line; the discounts are written in the
notes; each option and item note as a text line under it;
`total` = the products' total after discounts (the delivery fee has no item
in xqpos, so it goes in the notes with the customer's total); `pay` = CASH,
with "card on delivery" in the notes. `when` is not sent: scheduled orders
don't exist yet.

**Sizes.** `payload.SIZE_CHILDREN` lists each sized product's child codes
(regular, large) from the ΜΕΛΗ export. The customer's size option is found
by its code (the same in every language): `REGULAR_SIZE` / `LARGE_SIZE`.
A sized product with no size choice on the site (Φίλτρου) goes as the
regular size. «Φτιάξτε το δικό σας χυμό» has its own size choice
(400ml / 500ml +€0.40, codes MYJUICE-400/500), which replaced the separate
«… XL» product (NEW-017, switched off on 2026-12-24). The size option isn't
sent as text.

**What can't be sent.** Orders with a product whose code is temporary
(`NEW-…`, `WOO…`) or empty are not sent: the portal says "enter it in the
POS by hand" and names the products.

**Never twice.** Errors are split by `client.XqposError.retry`: no answer,
timeouts and 5xx (POS offline) are retried after 1, 2, 5 and 10 minutes,
then shown as "not sent" with a "send again" button; a 420 (xqpos refused
the order) fails at once. Any attempt after a failure first asks
`load?ref=<number>`, because a failed attempt may still have reached xqpos.
A row claims the sending (`queued → sending`) under a row lock, so two
workers can't send the same order; a "sending" older than 5 minutes (worker
cut off) can be sent again, checked first the same way.

**Cancelling.** An order cancelled after it was sent is not voided by us
(the POS may already have printed a receipt); the portal reminds staff to
cancel it in the POS too.

**Automatic acceptance.** `Store.auto_accept` (admin and a switch in the
portal, which asks first). After an order is placed, a task accepts it with
the store's default pickup/delivery time, as the system (no staff user). The
board marks such orders, and the portal rings once and prints the ticket
when one arrives, since it never rang as "new".

**Keys.** `XQPOS_<NAME>_X4ID` / `XQPOS_<NAME>_APIKEY` in the server's
`.env`, `<NAME>` from the slug (`mondays-agia-paraskevi` → `AGIA_PARASKEVI`).
Never in the repository.

## Consequences

- Staff stop typing orders, and POS totals match what customers pay.
- Since 2026-12-24 orders with coffees and juices are sent too (sizes in
  `di`). A new size option, or a new sized product, needs its code added to
  the tables in `payload.py`.
- Product codes must stay right: a wrong code makes xqpos refuse the order
  (shown as "not sent" with xqpos's message), and a new product needs its
  xqpos code before it can be sent.
- With discounts in the prices, the POS shows lower product prices instead
  of a discount line, and its reports count the discount as lower sales. If
  xqpos fixes #1040, `_discount_per_unit` can go and the lower `total` alone
  does it.
- Options aren't xqpos materials, so the POS doesn't count them (e.g. oat
  milk used); prices are still right because they're in our price.
