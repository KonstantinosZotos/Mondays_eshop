# 0012. Following orders: auto-complete, order history, order again, louder alarm

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Four things came up after the store portal (ADR 0011):

1. Staff sometimes forget to press "Completed". The order then stays on the
   board, and the customer's page keeps saying "on the way" forever.
2. Logged-in customers can't see their past orders or repeat one.
3. A customer who goes back to the menu after ordering loses sight of the
   order unless they kept the tracking link.
4. The new-order chime is too soft for a busy café.

## Decision

**Auto-complete 60 minutes after the promised time.** It uses the same
pattern as the 10-minute auto-cancel (ADR 0010):

- When staff accept an order, a background task is queued to run at the
  promised time + `ORDER_AUTO_COMPLETE_MINUTES` (60). Every estimate change
  queues a new one.
- When a task runs, it checks the order again after locking it. A task whose
  deadline has moved finds the order not due yet and does nothing. So there
  is no need to cancel old tasks.
- Completing straight from "accepted" isn't allowed in the normal status
  flow. `_change_status` therefore takes an `allowed` rule for system
  changes, checked after locking.
- The history records "Ολοκληρώθηκε αυτόματα" with no staff member. No email
  is sent: completed orders never send one.
- The safety net becomes `orders_close_overdue` (command
  `close_overdue_orders`, previously `expire_overdue_orders`). It covers both
  deadlines and runs on every board refresh.

**My orders: `GET /api/v1/orders/mine/`**
- For logged-in customers only, 10 per page, newest first.
- A short summary per order (`OrderSummarySerializer`): store, status, total
  and item names, fetched in a fixed number of queries.
- Only orders placed while logged in. Earlier guest orders with the same email
  aren't claimed.
- The account page shows the 2 latest orders. "All orders" opens the full
  list.

**"Your order" bubble: `GET /api/v1/orders/recent/?ids=…`**
- Returns orders of the last 24 hours: those whose tracking IDs the device
  sends (at most 10), plus a logged-in customer's own orders.
- Guests have no account, so the device remembers the IDs of orders it placed
  (localStorage).
- Tracking IDs are long random UUIDs, the same secret the tracking page
  already uses, so this reveals nothing new.
- Finished orders are included, so the bubble can show the ending
  ("Ολοκληρώθηκε. Καλή απόλαυση!") for 15 minutes.
- The app asks every 15 seconds while an order is in progress, otherwise
  every minute, and only while the page is open.

**Order again, rebuilt in the app.**
- Order items now include `product_id` and each option's `modifier_id`.
- The app rebuilds each item against today's menu with the product popup's
  rules (`selection.ts`): options must exist, be in stock and fit the groups,
  and required groups must be filled.
- Items that don't fit are left out, and the customer is told how many.
- The cart is replaced after asking, as in efood and Wolt. Prices are always
  today's: the server prices the cart again anyway.
- If no store is chosen yet, the start page comes first. The order to repeat
  waits in sessionStorage.

**A louder alarm.**
- A 3-note bell played twice, mixing a square wave with a pure tone, every 3
  seconds, and every 1.5 seconds after a minute unanswered.
- It goes through a compressor and a gain boost: the compressor flattens the
  peaks, so the sound can be louder without crackling.
- The screen edge flashes red while orders wait, steady red for people who
  ask their device for reduced motion.
- A "Δοκιμή ήχου" button lets staff set the computer's volume, because a
  browser can't play louder than the system volume.

## Alternatives considered

- **Cancel old auto-complete tasks when the estimate changes:** more code, and
  it races with the worker. Re-checking when the task runs is simpler and
  always correct.
- **A server endpoint that builds the reordered cart:** one more endpoint with
  the same rules the app already has. The server still prices and validates
  everything at checkout.
- **Claiming guest orders by verified email:** useful, but it links orders the
  customer may not expect to see. It can come later.
- **A recorded sound file:** needs a licensed recording. A synthesised bell
  needs no file and can be tuned in code.

## Consequences

- Orders accepted before this change have no auto-complete task. The board's
  safety net completes them.
- Item names in "My orders" are in Greek: order snapshots are kept in Greek
  for the store (ADR 0009).
- In production, `close_overdue_orders` should run on a schedule (step 12).
