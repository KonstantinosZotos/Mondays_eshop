# Load test

Simulates many people using the site and the ordering app at the same time,
to see how the server copes: response times, errors, CPU and memory.
It uses [Locust](https://locust.io); the visitors are described in
[locustfile.py](locustfile.py) (3 of 4 browse, 1 of 4 places a real order).

**Only against the test addresses, never the live shop.** The test places real
orders, so the server's email is switched off while it runs, and the orders
are deleted afterwards (before email goes back on). The bot protection
(5 orders an hour per address, the Turnstile check) is switched off with it,
since one computer placing hundreds of orders is exactly what it blocks.

## 1. On the server: email and bot protection off

```sh
ssh mondays@<server>
cd ~/mondays_eshop/deploy
docker compose -f docker-compose.yml -f compose.loadtest.yml up -d backend worker
```

## 2. On your computer: run it

```sh
uvx locust -f loadtest/locustfile.py --host https://order.mondays-test.mondayscafe.gr
```

Open http://localhost:8089, set the number of users and how fast they arrive
(e.g. 100 users, 5 per second), and press Start. Go up in steps (10, 50, 100,
200...) and watch where response times start to climb.

Meanwhile on the server, `docker stats` shows each container's CPU and memory,
and `docker compose logs -f backend` any errors.

What the numbers mean:
- **Median / 95%ile**: half of the requests / 95 in 100 were faster than this.
  The 95%ile is what the slowest customers feel.
- **RPS**: requests per second the server is answering.
- **Failures**: anything that wasn't a normal answer, with the reason.

If responses slow down while the server's CPU stays low, the limit is your
internet connection (upload), not the server.

## 3. On the server: clean up, then everything back on

In this order: the test orders' queued emails then find no order and send
nothing.

```sh
docker compose exec backend python manage.py delete_load_test_orders
docker compose up -d backend worker
```

The test's orders have customer emails `@loadtest.invalid` (a domain reserved
for tests, where nothing can be delivered); the command deletes exactly those
and continues the order numbers after the last real order.
