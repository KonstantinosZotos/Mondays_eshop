# 0019. Deployment: one Hetzner server with Docker Compose and Caddy

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

The platform has to run somewhere: Django, its background worker,
PostgreSQL with PostGIS, and three React apps (marketing site, ordering app,
store portal). The traffic is a café chain's (a few stores, hundreds of orders
a day at most). HQ already rents servers at Hetzner. The existing server runs
the CRM, whose nginx owns ports 80/443; sharing it would have meant changing
the CRM's live setup and its certificate handling.

mondayscafe.gr's DNS and email are at a Greek provider (Plesk). Moving the
nameservers would mean copying every record, email included, without
mistakes.

## Decision

**A dedicated Hetzner Cloud server** (Ubuntu LTS, 2 vCPU, 4 GB RAM, x86) for
the e-shop only, Hetzner's daily backups on, Hetzner's firewall letting in
only 22, 80 and 443. No extra Volume: the data is small, the local disk is
faster, and Hetzner's backups cover only the local disk.

**Server basics** (once, as root): SSH keys only (no passwords), a `mondays`
user that runs the e-shop (Docker, no sudo), 2 GB swap, Docker with log size
limits, automatic security updates with a restart at 04:30 when one needs it,
time zone Europe/Athens (so the schedule reads in local time).

**Everything in one Docker Compose project** (`deploy/docker-compose.yml`),
so the server runs exactly what is in git:
- **caddy**, the front door. It gets and renews the Let's Encrypt
  certificates by itself (no renewal jobs to forget), redirects http to https,
  serves the React apps and uploads (with the range requests Safari needs for
  video), and passes `/api` and `/admin` to Django. Caddy over nginx +
  certbot: one small container instead of two, and nothing to renew by hand.
- **backend**: Django on gunicorn (`gthread` workers, so long video uploads
  aren't cut off), running as a normal user, without the test tools (the
  Dockerfile's `prod` target). It applies migrations and collects the
  admin's static files when it starts.
- **worker**: the background tasks.
- **db**: PostGIS, only reachable inside the project's network.
- **builder** (only run when asked): builds the three React apps into the
  volume Caddy serves, swapping each in only once its build succeeded. The
  marketing site's build reads the API directly (`http://backend:8000`).

**Addresses:** four per environment, all from `deploy/.env`: the site, `order.`,
`portal.` and `admin.` (Django admin and the API docs). Each app's address
also has `/api` and `/media`, so the browser only ever talks to one address
per app: no cross-site cookies or CORS. Uploads get a full address on the
site (`DJANGO_MEDIA_URL`), so API links are the same however Django was asked.

**Test, then production, on the same server:** first on
`*.mondays-test.mondayscafe.gr` with `DEPLOY_ENV=test` (every response says
`X-Robots-Tag: noindex`; no analytics IDs). Going live means new addresses
in `.env`, `DEPLOY_ENV=production`, the analytics ID, and a rebuild.

**The website lives at www.mondayscafe.gr; the bare mondayscafe.gr stays on
the mail server.** (Changed on 2026-12-07, the day after launch.) The stores'
phones and computers were set up with "mondayscafe.gr" as their mail server,
so when that name moved to the new server their email stopped working. DNS
gives one address per name, so the bare name went back to Plesk (email), which
redirects website visitors to https://www.mondayscafe.gr (about 0.15 s, once:
browsers remember the permanent redirect). The new server redirects the bare
name too (`SITE_REDIRECT_FROM`) for whoever still reaches it while DNS updates.
Moving the mailboxes to this server later would allow going back to the bare
name.

**DNS: change A records, not nameservers.** At launch, `mondayscafe.gr`,
`www`, `order`, `portal` and `admin` get A records pointing at the server, at
the current provider. Email and every other record stay untouched, and going
back is a matter of changing the A records again. The day before, their TTL
goes down to 300 seconds, so the switch (or a rollback) spreads in minutes.

**Email** goes out through the mondayscafe.gr mailbox (`no-reply@`) on port
587 with STARTTLS: Hetzner blocks 25 and 465 on new servers, and sending
through the domain's own mail server keeps its SPF/DKIM records valid.

**Secrets** live only in `deploy/.env` on the server (`chmod 600`): the
database password and Django key are generated there, and the email password
is typed there. `deploy/.env.example` lists every setting, empty.

**Schedule** (`deploy/crontab`, for the `mondays` user): closing overdue
orders every 5 minutes, expiring loyalty daily, a database backup daily
(kept 14 days, `deploy/backup.sh`), and rebuilding the marketing site daily
at 04:00 with the latest prices and stores.

**Deploying** is pulling from GitHub on the server (a read-only deploy key)
and running Compose; `deploy/README.md` lists the steps. Automatic deploys
from GitHub can come later.

## Consequences

- One server is a single point of failure. Acceptable for this size; Hetzner
  backups and the database dumps make a rebuild on a new server an hour's
  work. Moving the database to its own server later needs only a new
  `DATABASE_URL`.
- HSTS is sent for each exact address only, without `includeSubDomains` or
  `preload`: other mondayscafe.gr subdomains (mail, the CRM) live elsewhere,
  and preload is almost impossible to undo.
- Builds happen on the server and need about 1-1.5 GB of memory for a minute;
  with 4 GB plus swap that's fine next to the running apps. If it ever isn't,
  the images can be built by GitHub Actions instead.
- Rate limits are counted in the database cache, shared by all processes (ADR 0020).
- Uploaded files are in a Docker volume on the server's disk. If they grow
  large (many videos), they can move to a Hetzner Volume.
