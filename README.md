# Mondays

Online ordering platform for Mondays café: pickup and delivery from multiple
stores, loyalty, coupons, a portal for each store, and receipts through the
stores' tax software.

| Surface | URL (production) | Code |
|---|---|---|
| Marketing site | mondayscafe.gr | `frontend/apps/site` |
| Ordering app | order.mondayscafe.gr | `frontend/apps/order` |
| Store portal | portal.mondayscafe.gr (also as a Windows app) | `frontend/apps/portal`, `frontend/apps/desktop` |
| API + admin | (later) | `backend/` |

## Project structure

```
backend/                Django + Django REST Framework API
  config/               project settings (base / dev / test / prod) and URLs
  apps/                 one folder per business module
    core/               shared building blocks (base models, health check)
    accounts/           users, saved addresses, login (django-allauth)
    stores/             stores, opening hours, delivery zones, store staff
    catalog/            products, catalogues (price lists), modifiers, menu API, cart quote
    orders/             checkout, orders, status flow, auto-cancel after 10 minutes
    notifications/      order emails (sent by the background worker) and the email log
    portal/             the store portal's API (staff of each store, HQ for all)
    website/            marketing site: gallery, favourites, form messages
frontend/               pnpm workspace with all web apps
  apps/order/           customer ordering app (React + TypeScript + Vite)
  apps/portal/          store portal for staff: orders board, stock, pause, closing pickup/delivery, ticket printing
  apps/desktop/         the store portal as a Windows app (Electron): sound and printing without browser limits
  apps/site/            the marketing site mondayscafe.gr (pre-rendered pages, Greek + English)
  packages/api/         typed API client, generated from the backend's OpenAPI schema
  packages/web/         code shared by the websites: login, money, times, form errors
deploy/                 running it on the server: Docker Compose, Caddy, backups, schedule
docs/architecture/      database design
docs/adr/               architecture decision records: why things are built this way
docker-compose.yml      local database and backend
```

Architecture: a **modular monolith**, explained in
[docs/adr/0001-modular-monolith.md](docs/adr/0001-modular-monolith.md).

## Running locally

**Requirements:** Docker Desktop, Node.js 26+, pnpm, and uv.

```bash
# 1. Create your local settings file (first time only), then set DJANGO_SECRET_KEY in it
cp .env.example .env

# 2. Start the database, the API, the background worker and the email inbox
#    (applies migrations automatically)
docker compose up

# 3. In a second terminal, start the ordering app
cd frontend
pnpm install
pnpm dev:order

# 4. Optionally, in a third terminal, the store portal
pnpm dev:portal
```

| What | Where |
|---|---|
| Ordering app | http://localhost:5173 |
| Store portal | http://localhost:5174 |
| API docs (Swagger) | http://localhost:8000/api/docs/ |
| Health check | http://localhost:8000/api/health/ |
| Django admin | http://localhost:8000/admin/ |
| Login/signup API docs (allauth) | http://localhost:8000/_allauth/openapi.html |
| Email inbox (Mailpit) | http://localhost:8025 |

Create an admin login, load the initial stores and a demo menu (first time only):

```bash
docker compose exec backend python manage.py createsuperuser
docker compose exec backend python manage.py load_initial_stores
docker compose exec backend python manage.py seed_demo_menu
```

The stores' opening hours are placeholders to
correct in admin. Each starts with a temporary 4 km delivery zone.

**The real menu** comes from the old ordering site (order.mondayscafe.gr). Export
the products in its WordPress admin (Tools → Export → Products), then:

```bash
docker compose cp export.xml backend:/tmp/export.xml
docker compose exec backend python manage.py import_woocommerce_menu /tmp/export.xml --dry-run
docker compose exec backend python manage.py import_woocommerce_menu /tmp/export.xml
```

It creates the products with their xqpos codes, the option groups, photos and one
catalogue per store, and switches off the demo menu. It can be run again. See
ADR 0016.

The demo menu is for development only: made-up prices and `DEMO-` product
codes, in a "Greece (demo)" catalogue used by every store. See a store's menu
at http://localhost:8000/api/v1/stores/mondays-kallithea/menu/ (add the header
`Accept-Language: en` for English).

## Trying an order

1. Order something at http://localhost:5173 (any store, pickup is quickest).
2. The "order received" email appears in Mailpit (http://localhost:8025), sent
   by the **worker** container (background tasks; see ADR 0010).
3. In admin, open **Orders → Orders**, pick the order, and use **Accept** (with
   minutes), **Reject**, **Ready / Out for delivery**, **Completed**.
4. The order page in the ordering app updates by itself within 10 seconds, and
   the "accepted" email arrives.

Orders a store doesn't answer within 10 minutes are cancelled automatically
("store did not respond"), and accepted orders staff never mark as completed
are completed 60 minutes after their promised time. See the worker's activity
with `docker compose logs -f worker`. If the worker was stopped, catch up with:

```bash
docker compose exec backend python manage.py close_overdue_orders
```

Logged-in customers find their orders under **My account → My orders**, with
**Order this again**. After ordering, a "your order" bar follows the customer
on every page until the order is finished.

**Bot protection** ([ADR 0020](docs/adr/0020-bot-protection-for-orders.md)):
at most 5 orders an hour from one address, at most 2 orders waiting per phone
or email, a hidden trap field, and Cloudflare Turnstile when its keys are set
(`VITE_TURNSTILE_SITE_KEY` for the app, `TURNSTILE_SECRET_KEY` for Django;
without them, no check). Phone numbers and emails that send fake orders can be
blocked in admin: **Orders → Blocked customers**. While testing locally, many
orders in a row hit the hourly limit; clear it with
`docker compose exec backend python manage.py shell -c "from django.core.cache import cache; cache.clear()"`.

## Coupons

HQ creates coupons in admin (**Promotions → Coupons**): percentage or fixed
amount off, free delivery or a free product, with dates, a minimum order,
delivery/pickup only, chosen stores or products, and usage limits (1 per
customer by default). Customers type the code at checkout, or open a link
that applies it, e.g. http://localhost:5173/?coupon=SUMMER10. Each coupon's
uses are listed on its admin page; uses of failed orders are marked void and
don't count.

**Automatic coupons** (tick **automatic (no code)**) need no code: they apply
by themselves to every order that meets their conditions, e.g. a permanent
10% e-shop discount. They show in the cart and at checkout; a customer's code
applies on top, on what's left. The environmental tax inside some prices
(`ENVIRONMENTAL_TAX`, e.g. the Freddo's €0.10) is never discounted: 10% off a
€2.30 Freddo is €0.22. See [ADR 0021](docs/adr/0021-automatic-discounts.md).

## Loyalty points

The points program is set up in admin (**Loyalty → Points programs**) and is
**off** until you tick **active**. All numbers are settings: points per euro,
per order and/or per item ("10 points for every coffee"), welcome bonus, the
reward ("70 points = €2.00", optionally in full steps), minimum to use,
maximum share of an order, expiry. Customers then earn points on completed orders,
use them at checkout, and see their balance, history and member QR code under
**My account**. Corrections: **Loyalty → Points history → Add**.

**Stamp cards** (**Loyalty → Stamp cards**) run next to points, as many as
you like: which products/categories earn stamps, how many are needed ("9
coffees, the 10th free"), which can be the free reward (optionally capped),
dates and expiry. A full card's reward is applied at checkout automatically
(customers can keep it for later); the free item earns no stamp.

Expire inactive points and stamps once a day with:

```bash
docker compose exec backend python manage.py expire_loyalty
```

## The store portal

Store staff use the portal (http://localhost:5174) on a tablet or PC in the
store: new orders appear within 5 seconds with a repeating bell and a
flashing screen edge, and staff
accept them with one tap on the minutes, reject them with a reason, mark them
ready / out for delivery / completed, mark items out of stock until closing,
pause online orders, and close pickup or delivery until they open it again
(e.g. no courier today).

**Staff accounts:** in admin, create a user (**Users → Add**), then open the
store (**Stores**) and add the user under **Store staff**. Staff see only their
store; HQ users ("staff status" in admin) see every store. On the first login
allauth emails a code to confirm the email address (in development: Mailpit).

**On the store's device:** press **Enable sound** once after opening the
portal (browsers block sound until the page is touched), then **Test sound**
to set the computer's volume: the browser can't play louder than that. The
bell rings faster after a minute unanswered. The screen stays on while the
portal is open.

**Ticket printing (80 mm thermal printer):** tickets print automatically when
an order is accepted (switch **Automatic printing** off per device) and from
**Print** on any order. Set the thermal printer as the computer's default
printer, with 80 mm paper and no margins.

**On the store PCs, use the Windows app** «Monday's Κατάστημα» (☰ → «Λήψη
εφαρμογής για Windows» in the portal; [ADR 0024](docs/adr/0024-windows-store-app.md),
`frontend/apps/desktop`). It rings without a tap, keeps ringing when minimised,
prints without a dialog and starts with Windows. Without the app, start Chrome in
kiosk-printing mode to print without the dialog, e.g. on Windows a shortcut to:

```
chrome.exe --kiosk-printing --app=https://portal.mondayscafe.gr
```

`--kiosk-printing` prints straight to the default printer; `--app` opens the
portal in its own window without the address bar.

## The marketing site

The new mondayscafe.gr lives in `frontend/apps/site` (why and how:
[ADR 0018](docs/adr/0018-marketing-site.md)). With Django running:

```bash
pnpm --filter @mondays/site dev        # http://localhost:5175 (Greek), /en (English)
pnpm --filter @mondays/site build      # every page as HTML in apps/site/build/client
pnpm --filter @mondays/site preview    # look at the built pages
```

- **Texts:** `src/content/` (one file per page, Greek and English side by side).
  `*word*` shows a word in the green italic serif, `_word_` in the logo font.
- **Data:** stores, favourites and loyalty numbers are read from the API while
  the site builds (`API_URL`, default `http://localhost:8000`). Rebuild to
  publish new prices. Store open/closed updates live in the browser.
- **Home page favourites** are picked and ordered in admin (Website → Home
  page favourites); with none picked the site shows the best sellers.
- **Contact and franchise messages** are saved in admin (Website → Messages
  from the site) and emailed to `CONTACT_EMAILS` / `FRANCHISE_EMAILS`. In
  development they arrive in Mailpit (http://localhost:8025).
- **Gallery photos and videos** are managed in admin (Website → Gallery photos;
  drag to re-order). For a video, add its cover photo and the MP4 in the same
  item. A whole folder of photos can be added at once:
  `docker compose exec backend python manage.py import_gallery <folder> --descriptions descriptions.json`.
- **Settings for a production build:** `API_URL`, `VITE_SITE_URL`
  (https://mondayscafe.gr), `VITE_ORDER_URL` (https://order.mondayscafe.gr),
  `VITE_GA_ID` (Google Analytics, `G-H9FEG6CR1T`) and, if Google Ads are used,
  `VITE_GOOGLE_ADS_ID`. Without the analytics IDs the site sets no cookies and
  shows no cookie banner (so development visits aren't counted).
- **The build also writes** `sitemap.xml` and `robots.txt`. The redirects from
  the old WordPress addresses are listed in `src/lib/redirects.ts`; after
  changing it, run `pnpm --filter @mondays/site redirects` to update the web
  server's copy (`deploy/caddy/redirects.caddy`).
- **The LORE font** (logo lettering; web licence confirmed by HQ): its web
  versions are in `apps/site/public/fonts/`. The original OTF files stay out of
  git; to make the web versions again, put them in `apps/site/src/assets/fonts/`
  and run:

  ```bash
  cd frontend/apps/site
  for f in BOLD BOLDALTERNATES; do
    uvx --from 'fonttools[woff]' pyftsubset src/assets/fonts/LORE-$f.OTF --glyphs='*' \
      --flavor=woff2 --output-file=public/fonts/lore-$(echo $f | tr A-Z a-z | sed 's/boldalternates/bold-alt/').woff2
  done
  ```

## Testing on your phone

Phones on the same Wi-Fi can use the dev servers through your Mac's address:

1. Find it: `ipconfig getifaddr en0` (for example `192.168.0.172`).
2. Put it in `.env` as `DEV_LAN_ADDRESS=192.168.0.172` and restart Django
   (`docker compose up -d backend`), so Django accepts that address.
3. Start the apps with `--host`, and point the site at the Mac instead of
   `localhost` (on the phone, "localhost" is the phone itself):

   ```bash
   cd frontend
   pnpm dev:order --host
   pnpm dev:portal --host
   API_URL=http://192.168.0.172:8000 VITE_ORDER_URL=http://192.168.0.172:5173 pnpm dev:site --host
   ```

4. On the phone open `http://192.168.0.172:5175` (site), `:5173` (ordering),
   `:5174` (portal).

Google address search in the ordering app only works there if the Google Maps
key also allows `http://192.168.0.172:5173/*` (Google Cloud → Credentials).

## Trying the login flow

Login is handled by django-allauth ([ADR 0003](docs/adr/0003-authentication.md)).
To try it without a frontend, use the mobile-app endpoints:

1. Open http://localhost:8000/_allauth/openapi.html, scroll to
   **Authentication: Account → POST /_allauth/{client}/v1/auth/signup**, click
   **Try it out**, choose `client` = `app`, and send `email`, `password`,
   `first_name`, `last_name` and `phone`. Copy `meta.session_token` from the
   response.
2. Open http://localhost:8025, find the verification email and copy the code.
3. **POST /_allauth/{client}/v1/auth/email/verify** with `client` = `app`,
   `{"key": "<code>"}`, and `X-Session-Token` = the token from step 1. The
   response contains a new `session_token`: you are logged in.
4. In http://localhost:8000/api/docs/, click **Authorize**, paste that token
   under `sessionToken`, and try `/api/v1/accounts/me/` and
   `/api/v1/accounts/addresses/`.

## Deployment

The e-shop runs on its own Hetzner server with Docker Compose, behind Caddy
(automatic HTTPS). The files are in [deploy/](deploy/), the steps in
[deploy/README.md](deploy/README.md), and the reasons in
[ADR 0019](docs/adr/0019-deployment.md).

## Common commands

**Backend** (run inside the container, which has the database and the map
libraries Django needs):

```bash
docker compose exec backend pytest                           # run tests
docker compose exec backend python manage.py makemigrations  # after changing models
docker compose exec backend python manage.py migrate         # apply migrations
```

**Translations** (Greek texts of emails, error messages and admin): after adding or
changing translatable text in Python or templates:

```bash
docker compose exec backend python manage.py makemessages -l el --ignore=.venv --no-location
# translate the new entries in backend/locale/el/LC_MESSAGES/django.po, then:
docker compose exec backend python manage.py compilemessages --ignore=.venv
```

Linting doesn't need the database, so it can run from `backend/` on your Mac:

```bash
uv run ruff check .        # find problems
uv run ruff format .       # auto-format code
```

**Frontend** (from `frontend/`):

```bash
pnpm test          # run tests (Vitest)
pnpm lint          # find problems
pnpm typecheck     # TypeScript checks
pnpm format        # auto-format code
pnpm build         # production build
pnpm api:sync      # after changing the API: refresh the frontend's API types
```

`pnpm api:sync` exports the OpenAPI schemas from Django, ours and django-allauth's
(needs `docker compose up`), and regenerates the TypeScript types in
`packages/api/src/`. CI fails if you forget.

The ordering app reads its settings from `frontend/apps/order/.env.local`
(copy `.env.example`); see that file for the Google Maps key.

## Continuous integration

Every push runs [.github/workflows/ci.yml](.github/workflows/ci.yml): linting,
formatting, a missing-migration check and tests for the backend, and
formatting, linting, type-checking and a build for the frontend.
