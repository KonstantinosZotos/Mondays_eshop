# Running the e-shop on the server

How the setup works and why: [ADR 0019](../docs/adr/0019-deployment.md).
Everything below runs on the server as the `mondays` user
(`ssh mondays@<server>`), in `~/mondays_eshop/deploy`, unless it says otherwise.

## First time

1. **Get the code** (the server has a read-only deploy key for the repository):
   ```sh
   git clone git@github.com:KonstantinosZotos/Mondays_eshop.git ~/mondays_eshop
   mkdir -p ~/logs ~/backups
   cd ~/mondays_eshop/deploy
   ```
2. **Settings:** `cp .env.example .env && chmod 600 .env`, then fill it in.
   The database password and Django key are generated without being shown:
   ```sh
   sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" .env
   sed -i "s/^DJANGO_SECRET_KEY=.*/DJANGO_SECRET_KEY=$(openssl rand -hex 50)/" .env
   ```
   The email password and the Google Maps key are typed in with `nano .env`.
3. **Start:** `docker compose up -d --build`. Caddy gets the certificates in
   the first minute (the DNS A records must point at the server).
4. **Build the React apps:** `docker compose run --rm builder`.
5. **An admin account** (you choose the password):
   `docker compose exec backend python manage.py createsuperuser`
6. **The schedule:** `crontab ~/mondays_eshop/deploy/crontab`

## Updating

```sh
cd ~/mondays_eshop && git pull && cd deploy
docker compose up -d --build        # backend, worker, Caddy (migrations run by themselves)
docker compose build builder && docker compose run --rm builder
```

Only the marketing site, e.g. after changing prices: `docker compose run --rm builder site`
(it also runs every night at 04:00).

## Looking around

```sh
docker compose ps                    # is everything up?
docker compose logs -f backend       # Django's log (also: worker, caddy)
docker compose exec backend python manage.py shell
tail ~/logs/*.log                    # the scheduled jobs
```

## Backups

- Hetzner backs up the whole server every day (database, uploads, settings).
- `backup.sh` dumps the database every night to `~/backups` (14 days kept).

Restoring a dump (this **replaces** the database):

```sh
docker compose stop backend worker
docker compose exec -T db sh -c 'dropdb -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' < ~/backups/db-YYYY-MM-DD.dump
docker compose start backend worker
```

## Going live (from the test addresses)

1. The day before: in Plesk, lower the TTL of `mondayscafe.gr`, `www` and
   `order` to 300 seconds.
2. In `.env`: the real addresses (`SITE_HOST=www.mondayscafe.gr` with
   `SITE_REDIRECT_FROM=mondayscafe.gr`, see ADR 0019 on why the bare name stays on the mail server;
   `ORDER_HOST=order.mondayscafe.gr`, `PORTAL_HOST=portal.mondayscafe.gr`,
   `ADMIN_HOST=admin.mondayscafe.gr`), `DEPLOY_ENV=production`,
   `VITE_GA_ID=G-H9FEG6CR1T`.
3. In Plesk: A records for `mondayscafe.gr`, `www`, `order`, `portal`, `admin`
   pointing at the server. Leave every other record (email) as it is.
4. `docker compose up -d` and `docker compose run --rm builder`.
5. Check the site, an order end to end, the old addresses' redirects; submit
   `https://mondayscafe.gr/sitemap.xml` in Google Search Console.

To go back: point the A records at the old server again.
