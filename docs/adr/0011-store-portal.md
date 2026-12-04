# 0011. Store portal

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Each store needs a screen, usually a tablet or PC near the counter, to see
new orders as they come in, answer them quickly, print a kitchen ticket on
its 80 mm thermal printer, mark items out of stock and pause online orders
when overloaded. Django admin works but is built for HQ, not for a busy
counter.

## Decision

**A separate app** (`frontend/apps/portal`), Greek only, sharing the API
types (`@mondays/api`) and the login, money and time code (`@mondays/web`,
extracted from the ordering app) with the customers' app. Its API lives in a
`portal` module that owns no tables: it combines orders (the step 7 workflow),
catalog (out of stock) and stores (pause), and checks on every request that
the user works in the store (`StoreMembership`) or is HQ (`is_staff`).

**New orders within 5 seconds by polling.** The board asks the server every
5 seconds, also while the tab is in the background. A repeating chime (made
with the Web Audio API, no sound file) plays every 4 seconds while any order
is waiting, and the tab title shows the count. Countdowns use the server's
clock (sent with every board), so a tablet with a wrong clock still counts
down correctly. The screen is kept on with the Screen Wake Lock API.

**Answering in one tap:** the server sends, with each order, the actions its
status allows; the card shows only those. Accepting is one tap on 10 / 15 /
20 / 30 / 45 minutes (the store's default highlighted); rejecting offers
quick reasons the customer sees.

**Kitchen tickets** are an HTML layout for 80 mm paper printed with the
browser's print, shown alone by a print stylesheet. They print automatically
on accept (a per-device setting) and on demand. Chrome's `--kiosk-printing`
mode prints to the default printer without a dialog.

**Pausing** stores `paused_until` on the store (replacing an on/off switch):
15, 30 or 60 minutes, or until closing. A pause ends by itself, so a forgotten
pause never carries over to the next day.

**Safety net for the 10 minutes.** Besides the per-order task (ADR 0010), the
board marks overdue pending orders of its store as "not responded" before
answering, and `manage.py expire_overdue_orders` (now `close_overdue_orders`,
ADR 0012) does the same for every store
(for a schedule in production). Orders placed before the task existed showed
the need.

**Customers see stock changes within 20 seconds.** The ordering app's menu
asks again every 20 seconds while open (it was every 2 minutes). When it
changes, the cart checks its items again, and an open product popup shows
"Just sold out" or names the chosen option that ran out, instead of letting
the customer add something the store can't make.

## Alternatives considered

- **WebSockets** (Django Channels + Redis): instant updates, but another
  server component; 5-second polling is enough for three stores and the code
  keeps it in one hook, so it can be swapped later.
- **The portal inside the ordering app**: one app fewer, but customers would
  download staff code, and the screens have different needs.
- **ESC/POS printing** (raw commands to the printer through a local agent):
  more control (paper cut, bold fonts), but needs software installed on each
  store PC; browser printing works with any printer driver.
- **Server-sent sound or push notifications**: browsers require user consent
  and HTTPS; one "Enable sound" tap per session is simpler for staff.

## Consequences

- Staff must open the portal and enable sound at the start of the shift.
- A device that loses connection shows the last board; it updates within 5
  seconds of reconnecting.
- In production, `close_overdue_orders` (ADR 0012) should also run on a schedule
  (step 12).
