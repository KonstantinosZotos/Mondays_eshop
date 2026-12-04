# 0016. Importing the real menu from the old ordering site

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Until now the e-shop only had a demo menu (`seed_demo_menu`). The real menu
lives on the old ordering site, order.mondayscafe.gr (WordPress + WooCommerce +
the WooFood plugin). There is no xqpos export yet, but the old site already
stores each product's xqpos code. HQ decided:
- import from the old site instead of waiting for xqpos
- skip the special-offer categories ("Καφές 1 + 1 δώρο"), which become coupons
- same prices in every store for now; catalogues are there for when they differ
- VAT 13%, except cocktails (alcohol) at 24%
- `foros` is the **Περιβαλλοντικός φόρος** (environmental tax): xqpos adds €0.10
  by itself to these products. The old site shows prices with the €0.10
  included, so it must be taken off when an order is sent to xqpos.

## Decision

**Two sources:**
- The WordPress export (Tools → Export, XML). It gives:
  - products, prices and categories
  - photos
  - the xqpos code (`pro_gnosi`; xqpos used to be called Prognosi)
  - the stores that sell each product (`checked_extra_stores`; empty = all)
  - `foros` (Yes/No)
- Each product's public page, for the WooFood option groups. The export only
  holds their ids. A page is fetched only when it has a group not seen yet
  (about 6 pages for the whole menu).

**Code layout, in the `catalog` module:**
- `woocommerce.py`: parsing only (XML, PHP-serialized lists, the order form's
  HTML). No database, so it is tested with small samples.
- `menu_import.py`: writes to the catalog in one transaction.
- `manage.py import_woocommerce_menu <xml> [--dry-run] [--no-images] [--cache-dir]`:
  downloads pages and photos, then calls the import.

**What is created:**
- **Products:** SKU = the xqpos code. Within a category, the old site's best
  sellers come first.
- **Options:** a temporary code, `WOO-OPT-<WooFood id>`. Step 10 replaces it
  with the real xqpos option code from xqpos's `?data` call.
- **Option group names:** the old titles were instructions or empty ("Επιλέξτε
  είδος ζάχαρης τσαι", "Επιλέξτε ."). Customers see short names in Greek and
  English instead ("Είδος ζάχαρης" / "Sweetener"), set in `GROUP_NAMES`.
  Several groups share a customer name, so the internal name (admin and the
  portal's stock page) says what the group is and where it's used: "Γάλα ·
  Τσάι", "Γάλα · Smoothies" (`INTERNAL_GROUP_NAMES`). A re-run finds each group
  by `ModifierGroup.import_code` (`woofood:<id>`) and never overwrites a name
  changed in admin. (The first version put ` · wf<id>` at the end of the name
  instead. Migration `catalog.0003` moved it to `import_code`.)
- **Catalogues:** one per store, named after it, with the same prices. A
  product limited to some stores is only in their catalogues.
- **`Product.includes_environmental_tax`** (admin: "Περιβαλλοντικός φόρος"):
  the `foros` flag. The amount is `settings.ENVIRONMENTAL_TAX` (€0.10). `pricing.xqpos_unit_price()` takes it off
  for xqpos (used in step 10).
- **The demo menu** is switched off: `DEMO-` products, their categories and the
  demo catalogue. It can't be deleted, because test orders point to it.

**Re-running** updates everything from the export. Products are matched by SKU,
categories by slug, and groups and options by WooFood id. English names are
only filled in when empty. Photos are never replaced.

## Alternatives considered

- **Waiting for an xqpos export:** it would have the real option codes, but
  nobody has it yet. The import works now, and step 10 fills in the codes.
- **The public WooCommerce Store API instead of the XML:** it has no xqpos
  code, no `foros` and no store limits.
- **One catalogue for every store:** fewer rows, but the store limits would
  have to be marked "unavailable" per store, and later price differences
  would need a split anyway.
- **Storing the price without the €0.10:** customers see the €0.10-included
  price everywhere, so that is what the e-shop stores. Only xqpos gets the
  lower price.

## Consequences

- The ordering app shows the real menu (116 products in 14 categories, 18
  option groups) with the old site's photos.
- Points rules, stamp cards and coupons that pointed to demo products or
  categories must be pointed to the real ones in admin.
- `pro_gnosi_cat`, a second code on coffees and juices (perhaps the XLarge
  item in xqpos), is not imported. Step 10 decides with xqpos's `?data`.
- English product names fall back to Greek until HQ fills them in. Many are
  English already.
