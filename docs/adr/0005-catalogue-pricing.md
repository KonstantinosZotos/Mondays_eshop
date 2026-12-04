# 0005. Catalogue-based pricing, calculated on the server

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

HQ manages one menu for every store. Today all stores charge the same prices,
but stores abroad will need other prices and currencies, and some products
may not be sold everywhere. Products have options (modifiers) with their own
rules: required or optional, minimum and maximum choices, and options that
open further choices ("Syrup" → "Syrup flavour"). Store staff must be able to
mark items out of stock without being able to change prices.

The browser and the mobile app show prices, but prices sent back by them
can't be trusted: anyone can edit a request.

## Decision

**Prices live in catalogues (price lists).** A catalogue lists products with
their price; each store uses exactly one catalogue; a product missing from a
store's catalogue isn't sold there. Modifiers have a default price that a
catalogue can override. Today there is one catalogue, used by all stores.

**One function builds a store's menu** (`catalog.selectors.store_menu`): which
products and modifiers are sold, at what price, and whether they are in stock.
It loads everything in a fixed number of queries (8) and assembles the tree in
Python. The menu API returns it as is.

**One function calculates prices** (`catalog.pricing.price_line`). Clients send
only what was chosen (product id, modifier ids as a tree, quantity), and the
server prices it against the menu, checking every rule. It is a pure function
(menu in, priced line out, no queries), so checkout loads the menu once for a
whole cart, and the rules are tested without a database.

**Out of stock is separate from prices:** a row "out of stock in store X until
T", by default the end of the store's working day, so items come back on their
own. Out-of-stock items are shown greyed out, not hidden.

**Smaller decisions:**

- Modifiers are taxed at their product's VAT rate (confirmed by the business).
- Nesting is one level deep: enough for real menus, and it keeps the admin,
  the API and the rules simple.
- The tree is sent nested (a group appears under every product that uses it)
  rather than normalised. The response is a little larger, but the ordering
  app reads it directly.
- Admin lists can be re-ordered by drag and drop (django-admin-sortable2), and
  the sort order can also be typed.

## Alternatives considered

- **A price on each product.** Simplest, but a second country would need a
  second set of products, or a price column per country.
- **A price per store.** Flexible, but every price change would be repeated
  for each store. Catalogues group stores that share prices.
- **Trusting the price in the order request.** Less code, but a customer could
  edit the request and pay €0.01.
- **Checking the rules in the frontend only.** Good for the user experience
  (and the ordering app will do it too), but not a protection: the server
  always checks again.

## Consequences

- A store without an active catalogue shows an empty menu. New stores must be
  added to a catalogue.
- New products must be added to each catalogue. An admin action adds missing
  products as *unavailable at €0.00*, so nothing is sold before HQ sets a
  price.
- Orders will copy names, codes, VAT and prices at the time of ordering
  (step 7), so later menu changes don't alter past orders.
- The product import from xqpos is deferred until an export with xqpos IDs is
  available; the demo menu (`seed_demo_menu`) covers development until then.
