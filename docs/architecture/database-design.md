# Database design

- **Status:** Approved
- **Date:** 2026-12-03

This document describes every table in the system, grouped by module, and the
reasoning behind the design. Diagrams use [Mermaid](https://mermaid.js.org/),
which GitHub renders automatically. In VS Code, install the "Markdown Preview
Mermaid Support" extension and open the preview (Cmd+Shift+V).

## Contents

1. [Design principles](#1-design-principles)
2. [Module dependencies](#2-module-dependencies)
3. [accounts](#3-accounts): users and addresses
4. [stores](#4-stores): stores, hours, delivery zones, staff
5. [catalog](#5-catalog): products, catalogues, modifiers, availability
6. [orders](#6-orders): orders, items, status history
7. [promotions](#7-promotions): coupons
8. [loyalty](#8-loyalty): points, stamp cards
9. [xqpos_sync](#9-xqpos_sync): sending orders to xqpos.io
10. [notifications](#10-notifications): email log
11. [website](#11-website): the marketing site's gallery, favourites and form messages
12. [Deliberately left for later](#12-deliberately-left-for-later)

---

## 1. Design principles

| Principle | What it means here | Why |
|---|---|---|
| **Each module owns its tables** | Tables are prefixed by module (`stores_store`, `catalog_product`, ...). Only the owning module writes to them. | Clear boundaries ([ADR 0001](../adr/0001-modular-monolith.md)). |
| **Money is `Decimal`, never `float`** | Prices are `DECIMAL(10,2)`. Each catalogue and order stores its currency (`EUR` for now). | Floats can't represent 0.10 exactly; 0.1 + 0.2 = 0.30000000000000004. Currency is ready for going abroad. |
| **Orders store snapshots** | An order line copies the product name, price, VAT and modifiers at checkout. | Changing a price next month must not change last month's orders or receipts. |
| **Balances come from ledgers** | Loyalty points and stamps are lists of transactions (+/-). The balance is their sum. | Full history and easy auditing ("why do I have 120 points?"), the same way banks track money. |
| **Deactivate, don't delete** | Products, stores and coupons have `is_active`. References from orders use `PROTECT`. | Old orders keep pointing to valid records. |
| **Translations as columns** | Translated text gets one column per language (`name_el`, `name_en`) via `django-modeltranslation`. | Simple queries, translated fields show up in admin, and adding a language is a migration. |
| **Real geography** | Locations are PostGIS `Point`s and zones are `MultiPolygon`s (WGS84, the GPS coordinate system). | The database itself answers "which zone contains this address?" and "which store is closest?". |
| **Timestamps everywhere** | Every table has `created_at` and `updated_at` (from `core.TimeStampedModel`). | Debugging and reporting. *Not drawn in the diagrams to keep them short.* |

**Notation in the diagrams:** `PK` primary key, `FK` foreign key (a link to
another table), `UK` unique. `||--o{` reads "one ... to zero or many ...".

---

## 2. Module dependencies

An arrow means "uses". Dependencies point one way, from the business flow
(orders) towards the foundations (core), so there are no circles.

```mermaid
flowchart RL
    accounts --> core
    stores --> accounts
    catalog --> stores
    promotions --> catalog
    loyalty --> catalog
    orders --> catalog
    orders --> promotions
    orders --> loyalty
    notifications -. reacts to events .-> orders
    xqpos_sync -. reacts to events .-> orders
```

- `orders` coordinates checkout. It *calls* promotions and loyalty services
  ("validate this coupon", "reserve these points").
- `notifications` and `xqpos_sync` *react* to order events ("order accepted").
  The orders module doesn't know they exist, so new reactions such as push
  notifications or CRM sync can be added without touching orders.
- Loyalty and promotion records keep the ID of the order they came from, for
  history.

---

## 3. accounts

```mermaid
erDiagram
    USER ||--o{ ADDRESS : "saves"

    USER {
        bigint id PK
        string email UK "login"
        string password "hashed"
        string first_name
        string last_name
        string phone "needed for delivery"
        string preferred_language "el or en, for emails"
        bool marketing_opt_in "newsletter consent (GDPR), later"
        bool is_staff "HQ: can open Django admin"
        bool is_active
    }
    ADDRESS {
        bigint id PK
        bigint user_id FK
        string label "Home, Work"
        string street
        string street_number
        string floor
        string doorbell_name
        string city
        string postal_code
        string notes "e.g. ring twice"
        point location "lat/lng from address autocomplete"
        bool is_default
    }
```

**Roles.** There's no single "role" column, because one person can be several
things:

- **Customer:** every user.
- **HQ admin:** `is_staff = true` (plus Django permission groups for finer control).
- **Store staff or manager:** a row in `stores.StoreMembership`, shown in the
  next section. One person can work in several stores.

**Guests** have no `User` row. Their name, email and phone are stored on the
order itself.

---

## 4. stores

```mermaid
erDiagram
    STORE ||--o{ OPENING_HOURS : "has"
    STORE ||--o{ SPECIAL_HOURS : "has"
    STORE ||--o{ DELIVERY_ZONE : "delivers to"
    STORE ||--o{ STORE_MEMBERSHIP : "employs"
    USER  ||--o{ STORE_MEMBERSHIP : "works in"

    STORE {
        bigint id PK
        string name "translated el/en"
        string slug UK "used in URLs"
        string phone
        string email
        string address
        point location "used for nearest-store search"
        bool offers_pickup "staff can close it from the portal"
        bool offers_delivery "staff can close it from the portal"
        decimal delivery_fee "per store"
        decimal min_order_for_delivery "per store"
        int default_pickup_minutes "suggested estimate"
        int default_delivery_minutes "suggested estimate"
        datetime paused_until "staff pause, ends by itself"
        bool is_active "visible at all"
    }
    OPENING_HOURS {
        bigint id PK
        bigint store_id FK
        int weekday "0 = Monday"
        time opens_at
        time closes_at
    }
    SPECIAL_HOURS {
        bigint id PK
        bigint store_id FK
        date date "e.g. Easter Sunday"
        bool is_closed
        time opens_at "if open with different hours"
        time closes_at
    }
    DELIVERY_ZONE {
        bigint id PK
        bigint store_id FK
        string name
        multipolygon area "drawn in admin or imported GeoJSON/KML"
        bool is_active
    }
    STORE_MEMBERSHIP {
        bigint id PK
        bigint user_id FK
        bigint store_id FK
        string role "staff or manager"
    }
```

- **Opening hours** allow several rows per weekday, which supports split shifts
  (e.g. 07:00–15:00 and 17:00–23:00). **Special hours** override them on a date,
  for holidays.
- **Delivery zones:** a store can have several zones (e.g. a main area plus a
  separate neighbourhood). Fee and minimum order are per store, as decided.
- **Finding the store for a delivery address:**
  1. Find active zones whose `area` contains the address point.
  2. If more than one store matches (zones shouldn't overlap, but in case they
     do), pick the one with the closest `location`.
  3. Check the store is open and `is_accepting_orders`.
- **Finding a store for pickup:** list open stores ordered by distance from the
  user.

---

## 5. catalog

This is the largest module. It answers three questions: *what do we sell*,
*at what price, in which stores*, and *with which options*.

### 5a. Products, catalogues and prices

```mermaid
erDiagram
    CATEGORY  ||--o{ PRODUCT : "groups"
    CATALOGUE ||--o{ CATALOGUE_PRODUCT : "lists"
    PRODUCT   ||--o{ CATALOGUE_PRODUCT : "priced in"
    CATALOGUE ||--o{ CATALOGUE_STORE : "applies to"
    STORE     ||--o| CATALOGUE_STORE : "uses one"
    STORE     ||--o{ STORE_PRODUCT_AVAILABILITY : "marks"
    PRODUCT   ||--o{ STORE_PRODUCT_AVAILABILITY : "marked in"

    CATEGORY {
        bigint id PK
        string name "translated"
        string slug UK
        image image
        int sort_order
        bool is_active
    }
    PRODUCT {
        bigint id PK
        string sku UK "the xqpos item ID: shared code for xqpos, e-shop and CRM"
        bigint category_id FK
        string name "translated"
        text description "translated"
        image image
        int vat_rate "6, 13 or 24 (needed for receipts)"
        bool includes_environmental_tax "Περιβαλλοντικός φόρος (€0.10), in the price; xqpos adds it itself"
        int sort_order
        bool is_active
    }
    CATALOGUE {
        bigint id PK
        string name "e.g. Greece 2027"
        string currency "EUR"
        bool is_active
    }
    CATALOGUE_STORE {
        bigint id PK
        bigint catalogue_id FK
        bigint store_id FK,UK "a store uses exactly one catalogue"
    }
    CATALOGUE_PRODUCT {
        bigint id PK
        bigint catalogue_id FK
        bigint product_id FK
        decimal price
        bool is_available "HQ can hide it without removing it"
    }
    STORE_PRODUCT_AVAILABILITY {
        bigint id PK
        bigint store_id FK
        bigint product_id FK
        datetime unavailable_until "staff: out of stock until..."
    }
```

**How catalogues work** (same idea as in `mondays_crm`, but assigned to stores
instead of clients):

- A **catalogue** is a price list. `CATALOGUE_PRODUCT` says "this product costs
  this much in this catalogue".
- Each store uses **exactly one** catalogue (the unique `store_id` in
  `CATALOGUE_STORE`), and one catalogue can serve many stores.
- If a product isn't in a store's catalogue, that store doesn't sell it. That's
  how "not all products are available everywhere" works.
- **Today:** one catalogue, "Greece", used by every store. **Abroad:** a second
  catalogue with its own prices and currency.

**Product codes:** every product already exists in xqpos with an ID. That ID is
stored as the product's `sku`, so orders sent to xqpos reference the right
items, and the initial product list can be imported from an xqpos export.

**"Out of stock today"** (store staff): staff set `unavailable_until`, usually
to the store's closing time, and the product returns automatically the next
day without anyone remembering to switch it back on. This is kept separate
from prices, so staff can never change prices.

**A product is orderable in store X when all of these hold:**
product active, category active, product in X's catalogue with
`is_available`, and no `unavailable_until` in the future for X.

### 5b. Modifiers (product options)

```mermaid
erDiagram
    PRODUCT        ||--o{ PRODUCT_MODIFIER_GROUP : "offers"
    MODIFIER_GROUP ||--o{ PRODUCT_MODIFIER_GROUP : "used by"
    MODIFIER_GROUP ||--o{ MODIFIER : "contains"
    MODIFIER       ||--o{ MODIFIER_CHILD_GROUP : "opens"
    MODIFIER_GROUP ||--o{ MODIFIER_CHILD_GROUP : "nested under"
    CATALOGUE      ||--o{ CATALOGUE_MODIFIER_PRICE : "overrides"
    MODIFIER       ||--o{ CATALOGUE_MODIFIER_PRICE : "priced in"
    STORE          ||--o{ STORE_MODIFIER_AVAILABILITY : "marks"
    MODIFIER       ||--o{ STORE_MODIFIER_AVAILABILITY : "marked in"

    MODIFIER_GROUP {
        bigint id PK
        string name "translated, shown to customers: Milk"
        string internal_name "admin and stock page: Γάλα · Τσάι"
        string import_code "menu import: woofood:164"
        int min_choices "0 = optional, 1+ = required"
        int max_choices "1 = pick one, 3 = up to three"
    }
    MODIFIER {
        bigint id PK
        bigint group_id FK
        string name "translated: Oat milk"
        string sku "xqpos item ID, if xqpos tracks this extra"
        decimal price "default extra charge, can be 0"
        bool is_default "pre-selected"
        int sort_order
        bool is_active
    }
    PRODUCT_MODIFIER_GROUP {
        bigint id PK
        bigint product_id FK
        bigint modifier_group_id FK
        int sort_order
    }
    MODIFIER_CHILD_GROUP {
        bigint id PK
        bigint modifier_id FK "choosing this..."
        bigint child_group_id FK "...opens this group"
        int sort_order
    }
    CATALOGUE_MODIFIER_PRICE {
        bigint id PK
        bigint catalogue_id FK
        bigint modifier_id FK
        decimal price "replaces MODIFIER.price in this catalogue"
    }
    STORE_MODIFIER_AVAILABILITY {
        bigint id PK
        bigint store_id FK
        bigint modifier_id FK
        datetime unavailable_until "e.g. oat milk ran out"
    }
```

**Groups are reusable.** "Milk" is created once and attached to every coffee,
so adding "Almond milk" updates every coffee at once.

**Example: Freddo Espresso**

```
Freddo Espresso                          €3.00  (from the catalogue)
├── Sugar            (choose exactly 1: min 1, max 1)
│   ├── Plain (default)                  +€0.00
│   ├── Medium                           +€0.00
│   └── Sweet                            +€0.00
├── Milk             (optional: min 0, max 1)
│   ├── Fresh milk                       +€0.00
│   └── Oat milk                         +€0.40
└── Extras           (up to 3: min 0, max 3)
    ├── Extra shot                       +€0.50
    └── Syrup                            +€0.30
        └── Syrup flavour (nested: choose exactly 1)
            ├── Caramel                  +€0.00
            └── Vanilla                  +€0.00
```

**Modifier prices:** the modifier's own `price` applies everywhere, unless a
catalogue overrides it (e.g. +€0.60 abroad). Product prices always come from
the catalogue.

**Validation** (`apps/catalog/pricing.py`, used again at checkout): the number
of choices is within min/max, nesting is limited to 2 levels (a modifier can
open a group, whose options open nothing), and chosen modifiers belong to the
product. Admin also refuses deeper nesting when HQ links groups, and the
database refuses a group whose maximum is 0 or below its minimum.

**Out of stock on the menu:** out-of-stock products and modifiers are shown
greyed out, not hidden. A product (or modifier) whose *required* group has
fewer options in stock than its minimum is greyed out too, since it can't be
ordered.

---

## 6. orders

```mermaid
erDiagram
    ORDER ||--|{ ORDER_ITEM : "contains"
    ORDER_ITEM ||--o{ ORDER_ITEM_MODIFIER : "with"
    ORDER_ITEM_MODIFIER ||--o{ ORDER_ITEM_MODIFIER : "nested"
    ORDER ||--o{ ORDER_DISCOUNT : "reduced by"
    ORDER ||--o{ ORDER_EVENT : "history"
    STORE ||--o{ ORDER : "receives"
    USER  |o--o{ ORDER : "places (empty for guests)"

    ORDER {
        bigint id PK
        uuid public_id UK "in tracking links; can't be guessed"
        string number UK "shown to people: 100245 (PostgreSQL sequence)"
        string idempotency_key UK "stops double-click duplicates"
        bigint user_id FK "empty for guests"
        bigint store_id FK
        string fulfilment "pickup or delivery"
        string status "see diagram below"
        string customer_name "snapshot, also for guests"
        string customer_email
        string customer_phone
        string language "el or en, for emails"
        string delivery_street "delivery address snapshot..."
        string delivery_street_number
        string delivery_floor
        string delivery_doorbell_name
        string delivery_city
        string delivery_postal_code
        string delivery_notes "for the courier"
        point delivery_location
        text customer_notes
        datetime requested_for "empty = ASAP; scheduled orders later"
        datetime placed_at
        datetime accept_by "placed_at + 10 min"
        datetime accepted_at
        datetime estimated_at "pickup: ready time, delivery: arrival"
        datetime completed_at
        string rejection_reason
        string currency "EUR"
        decimal subtotal "sum of items"
        decimal discount_total "sum of ORDER_DISCOUNT"
        decimal delivery_fee "snapshot from store"
        decimal total "what the customer pays"
        string payment_method "cash, card_on_delivery, card_online"
        string payment_status "pending, paid, failed, refunded"
    }
    ORDER_ITEM {
        bigint id PK
        bigint order_id FK
        bigint product_id FK "kept for reports"
        string product_sku "snapshot"
        string product_name "snapshot"
        decimal unit_price "snapshot, incl. modifiers"
        int quantity
        int vat_rate "snapshot"
        decimal line_total
        string notes "e.g. no ice"
    }
    ORDER_ITEM_MODIFIER {
        bigint id PK
        bigint order_item_id FK
        bigint parent_id FK "for nested choices (syrup to flavour)"
        bigint modifier_id FK "kept for reports"
        string modifier_sku "snapshot: xqpos ID, if any"
        string group_name "snapshot"
        string modifier_name "snapshot"
        decimal price "snapshot"
    }
    ORDER_DISCOUNT {
        bigint id PK
        bigint order_id FK
        string source "coupon, points, stamp_reward"
        string code "the coupon code"
        bool applies_to_delivery "free delivery: earns no points"
        bigint product_id FK "the item made free (coupon, stamp card)"
        string description "snapshot: SUMMER10 -10%"
        decimal amount
    }
    ORDER_EVENT {
        bigint id PK
        bigint order_id FK
        string event_type "status_changed, estimate_changed, ..."
        string from_status
        string to_status
        datetime estimated_at "new estimate, if changed"
        bigint actor_id FK "staff user; empty = system"
        string note
    }
```

**Order status flow** (no separate "preparing" status: accepting an order means
the store starts preparing it)

```mermaid
stateDiagram-v2
    [*] --> pending: customer places order
    pending --> accepted: store accepts and sets estimate
    pending --> rejected: store rejects
    pending --> not_responded: no answer in 10 min (automatic)
    pending --> cancelled: customer cancels
    accepted --> ready: pickup order is ready
    accepted --> out_for_delivery: delivery order leaves the store
    ready --> completed: customer collects
    out_for_delivery --> completed: delivered
    accepted --> cancelled: store cancels (rare)
    rejected --> [*]
    not_responded --> [*]
    cancelled --> [*]
    completed --> [*]
```

**Key decisions:**

- **No cart table.** The cart lives in the browser (and later the phone). At
  checkout the server **recalculates every price itself** from the catalogue.
  Prices sent by the browser are never trusted, so nobody can edit them in the
  browser to pay less.
- **`not_responded` is separate from `rejected`.** The customer sees a
  different message, and HQ can report which stores miss orders.
- **`accept_by` is stored on the order** instead of calculated from settings.
  The background job just looks for `status = pending AND accept_by < now`. If
  the 10 minutes ever change, orders already waiting keep their deadline.
- **`ORDER_EVENT`** records every status and estimate change with who made it
  and when. It powers the customer's live timeline, staff accountability, and
  "the store changed the estimate from 20 to 35 min".
- **`ORDER_DISCOUNT`** lists each discount separately (coupon, points, stamp
  reward). The receipt and the tax software need the breakdown, and new
  promotion types just add a new `source`.
- **`public_id` (UUID) vs `number`.** Guests track their order through a link
  containing the long random UUID, so nobody can guess other people's links.
  Staff and customers talk about the short `number`.
- **`idempotency_key`.** The app sends a unique key with each checkout. If the
  customer double-clicks or the network retries, the second request returns the
  same order instead of creating a duplicate.

---

## 7. promotions

```mermaid
erDiagram
    COUPON ||--o{ COUPON_REDEMPTION : "used in"
    ORDER  ||--o| COUPON_REDEMPTION : "uses at most one"
    COUPON }o--o{ STORE : "limited to (empty = all)"
    COUPON }o--o{ PRODUCT : "applies to / can be free (empty = all)"
    COUPON }o--o{ CATEGORY : "applies to / can be free (empty = all)"

    COUPON {
        bigint id PK
        string code UK "saved in capitals, typed in any case: SUMMER10 (made up for automatic ones)"
        bool is_automatic "applies by itself, without a code"
        string title "translated, shown to customers"
        string internal_note "admin only"
        string discount_type "percentage, fixed_amount, free_product, free_delivery"
        decimal value "10 (%) or 2.00 (EUR)"
        decimal max_discount "cap for percentage and free-product coupons"
        decimal min_order_total
        string fulfilment "any, pickup or delivery"
        datetime valid_from
        datetime valid_until
        int usage_limit_total "empty = unlimited"
        int usage_limit_per_customer "default 1, empty = unlimited"
        bool first_order_only
        bool combinable_with_loyalty "decided per coupon"
        bool allow_guests "default off: guests can use it only if enabled"
        bool is_active
    }
    COUPON_REDEMPTION {
        bigint id PK
        bigint coupon_id FK
        bigint order_id FK,UK
        bigint user_id FK "empty for guests"
        string customer_email "per-customer limits for guests"
        decimal discount_amount
        bool is_void "order rejected or cancelled: use is given back"
    }
```

- Everything is created in Django admin, as you asked.
- **One coupon per order** (the unique `order_id`).
- **Guests** can only use coupons with `allow_guests` switched on (off by
  default). Their per-customer limit is checked by email.
- **Usage limits** count non-void redemptions. If an order is rejected or
  cancelled, its redemption becomes void and the use returns to the customer.
- **Delivery minimum after discounts.** A discount on items counts against
  the delivery minimum: a €11 cart with a €2 coupon is a €9 order. Free
  delivery lowers only the fee.
- **Free product** coupons name products and/or categories ("any coffee").
  They, and stamp rewards, work as a discount equal to the price of the
  cheapest matching unit in the cart, with its options, optionally capped. The customer adds the item, and
  checkout makes it free. That's simpler and clearer than adding items
  automatically.

---

## 8. loyalty

Two kinds of program can run at the same time, both configured in admin:
one **points program**, and any number of **stamp cards**.

```mermaid
erDiagram
    POINTS_PROGRAM ||--o{ POINTS_RULE : "points per item"
    POINTS_RULE }o--o{ PRODUCT : "for"
    POINTS_RULE }o--o{ CATEGORY : "for"
    USER ||--o| LOYALTY_ACCOUNT : "has"
    LOYALTY_ACCOUNT ||--o{ POINTS_TRANSACTION : "ledger"
    STAMP_CARD_PROGRAM ||--o{ STAMP_CARD : "issued as"
    USER ||--o{ STAMP_CARD : "collects"
    STAMP_CARD ||--o{ STAMP_TRANSACTION : "ledger"
    STAMP_CARD_PROGRAM }o--o{ PRODUCT : "earn stamps / can be the reward"
    STAMP_CARD_PROGRAM }o--o{ CATEGORY : "earn stamps / can be the reward"

    POINTS_PROGRAM {
        bigint id PK
        string name
        decimal points_per_euro "e.g. 1 point per EUR 1 (0 = none)"
        int points_per_order "fixed points per order (0 = none)"
        int welcome_bonus_points "with the first completed order"
        int reward_points "70 points..."
        decimal reward_value "...are worth EUR 2.00 (0 = collect only)"
        bool redeem_in_steps "use 70, 140, 210... at a time"
        int min_points_to_redeem
        int max_redeem_percent "points can pay up to X% of an order"
        int expire_after_inactive_months "empty = never"
        bool is_active "only one active at a time"
    }
    POINTS_RULE {
        bigint id PK
        bigint program_id FK
        string name "translated: Every coffee"
        int points_per_item "e.g. 10 per coffee"
    }
    LOYALTY_ACCOUNT {
        bigint id PK
        bigint user_id FK,UK
        string member_code UK "random, shown as a QR code"
        int points_balance "cached sum of the ledger"
        datetime last_activity_at "last completed order (expiry)"
    }
    POINTS_TRANSACTION {
        bigint id PK
        bigint account_id FK
        string kind "earn, welcome, redeem, reverse, expire, adjust"
        int points "+ earned, - spent"
        bigint order_id FK "the order it came from"
        bigint created_by_id FK "admin, for manual adjustments"
        string note
    }
    STAMP_CARD_PROGRAM {
        bigint id PK
        string name "translated: Coffee card"
        int stamps_required "e.g. 9 stamps, 10th free"
        int stamps_per_item "usually 1"
        decimal reward_max_value "cap, e.g. free coffee up to EUR 4.50"
        datetime valid_from
        datetime valid_until
        int expire_after_inactive_months "default 12, empty = never"
        bool is_active
    }
    STAMP_CARD {
        bigint id PK
        bigint program_id FK
        bigint user_id FK
        int stamps_balance "cached sum of the ledger"
        datetime last_activity_at "last stamp (expiry)"
    }
    STAMP_TRANSACTION {
        bigint id PK
        bigint card_id FK
        string kind "earn, redeem, reverse, expire, adjust"
        int stamps
        bigint order_id FK
    }
```

**Rules:**

- **Earn when the order is completed**, not when it's placed, so rejected or
  cancelled orders never earn.
- **Redeem at checkout.** Points or stamps are deducted when the order is placed
  (a `redeem` row). If the order is rejected, cancelled or not responded to, a
  `reverse` row gives them back.
- **The cached balance** (`points_balance`, `stamps_balance`) is updated in the
  same database transaction as each ledger row, so it can never drift. The
  ledger is the source of truth; the cache keeps reads fast.
- **Expiry:** if a customer places no completed order for
  `expire_after_inactive_months`, the whole balance expires (an `expire` row).
  Simple for customers to understand: "order at least once every N months".
- **Tiers** were planned but left out (decided 2026-12-04); the tables for
  them are not built.
- **Guests earn nothing**, as decided. A coupon's `combinable_with_loyalty` flag
  decides whether points or stamp rewards can be used on the same order.

---

## 9. xqpos_sync

```mermaid
erDiagram
    STORE ||--o| XQPOS_STORE_CONFIG : "configured with"
    ORDER ||--o| XQPOS_SYNC_JOB : "sent via"

    XQPOS_STORE_CONFIG {
        bigint id PK
        bigint store_id FK,UK
        bool is_enabled
        json settings "store/terminal IDs, payment method codes"
        string credentials "encrypted API key"
    }
    XQPOS_SYNC_JOB {
        bigint id PK
        bigint order_id FK,UK "one receipt per order"
        string status "pending, sent, failed, gave_up"
        int attempts
        datetime next_attempt_at "retry with growing delay"
        string last_error
        string external_id "xqpos receipt/order ID"
        json last_response "for debugging"
    }
```

- This is the **outbox pattern**. When an order is accepted, an `XQPOS_SYNC_JOB`
  row is saved *in the same transaction*. A background worker then sends it to
  xqpos and retries with growing delays if xqpos is unreachable. An order can
  never be accepted without its job being saved, and the unique `order_id`
  means a retry can never create two receipts.
- `gave_up` jobs (after many failed attempts) alert HQ in admin.
- The exact `settings` fields depend on the xqpos API (step 10).
- **API keys are encrypted** in the database, so a leaked backup doesn't leak
  credentials.

---

## 10. notifications

```mermaid
erDiagram
    ORDER |o--o{ EMAIL_LOG : "about"

    EMAIL_LOG {
        bigint id PK
        bigint order_id FK "if about an order"
        string recipient
        string template "order_confirmed, order_not_responded, ..."
        string language
        string status "queued, sent, failed"
        string provider_message_id
        string error
        datetime sent_at
    }
```

When a customer says "I never got the email", support can check exactly what
was sent, when, and whether it failed.

---

## 11. website

Content of the marketing site (mondayscafe.gr) that HQ manages in admin.

```mermaid
erDiagram
    GALLERY_PHOTO {
        bigint id PK
        image image "web-sized on save (at most 2000 px)"
        image thumbnail "700 px wide, for the grid"
        file video "optional MP4; the photo is its cover"
        int width "of the web copy"
        int height
        string alt "translated: what the photo shows"
        int sort_order
        bool is_active
    }
    FEATURED_PRODUCT {
        bigint id PK
        bigint product_id FK "unique"
        int sort_order
    }
    INQUIRY {
        bigint id PK
        string kind "contact | franchise"
        string name
        string email
        string phone "required on franchise"
        string area "franchise: area of interest"
        text message "required on contact"
        string language
        bool is_handled "ticked by HQ"
        text notes "internal"
        datetime created_at
    }
    PRODUCT ||--o| FEATURED_PRODUCT : "picked for the home page"
    BLOCKED_CUSTOMER {
        bigint id PK
        string phone "or empty"
        string email "or empty"
        string note "why"
        datetime created_at
    }
```

- Camera photos (up to 15 MB) are made web-sized when saved, so the site never
  serves 6000-pixel images. `width`/`height` let the page keep each photo's
  place before it loads.
- An item can also be a video: an MP4 (H.264, up to 100 MB), checked by the
  file's contents and not only its name. The photo stays required, as the
  cover shown before it plays. Videos are stored as uploaded; nothing converts
  them, so iPhone clips must be saved as "Most Compatible" (or exported as MP4).
- `manage.py import_gallery <folder> --descriptions file.json` adds a folder of
  photos (how the current site's gallery was brought over).
- FEATURED_PRODUCT holds only the choice and order; price and photo come from
  the menus. Deleting a product removes its pick.
- INQUIRY rows are the site's form messages, kept until HQ deletes them. They
  hold personal data (name, email, phone), so they are only visible in admin.
- BLOCKED_CUSTOMER (orders module) lists phone numbers and emails whose online
  orders are refused (fake orders, ADR 0020); at least one of the two is set.

---

## 12. Deliberately left for later

These are kept out on purpose. The design leaves room for each without
redesigning existing tables:

| Feature | How it will fit |
|---|---|
| Online card payments | New `payments.Payment` table linked to the order; `Order.payment_method` already has `card_online`. |
| Scheduled orders | `Order.requested_for` already exists; only the UI and validation are missing. |
| Newsletter | `User.marketing_opt_in` already records consent; a newsletter module comes later. |
| Push notifications (mobile) | New `notifications.DeviceToken` table. |
| CRM sync | `Product.sku` is the shared key between the systems. |
| Menus by time of day (e.g. breakfast) | Optional time windows on categories or catalogue entries. |
| Cart synced across devices | Optional server-side cart for logged-in users. |
