"""
Load test: many simulated customers using the site and the ordering app at once.

    uvx locust -f loadtest/locustfile.py --host https://order.mondays-test.mondayscafe.gr

then open http://localhost:8089, choose the number of users and press Start.
Read loadtest/README.md first: the server's email must be off while it runs,
and the test orders deleted afterwards.

Two kinds of visitors, like real traffic, where most people look and fewer buy:
- Browser (3 of 4): the marketing site, then the ordering app's stores and a
  menu with its photos.
- Customer (1 of 4): the whole order: address, delivery check, menu, cart,
  checkout, a real order, then watching its tracking page.

Every simulated person pauses 2-6 seconds between steps, like a person reading.
"""

import random
import re
import uuid
from itertools import count
from urllib.parse import urljoin

from locust import HttpUser, between, task

# Orders are placed with emails at this reserved test domain: nothing can ever
# be delivered there, and manage.py delete_load_test_orders finds them by it.
EMAIL_DOMAIN = "loadtest.invalid"
LANGUAGE = {"Accept-Language": "el"}

# Delivery addresses are random points this far around these stores. Most fall
# in a delivery zone, some outside (those customers pick up instead).
AREAS = {
    "Kallithea": (37.9580, 23.7000),
    "Tavros": (37.9672, 23.6958),
}
SPREAD_DEGREES = 0.008  # about 700-900 m

ASSET = re.compile(r'(?:src|href)="(/assets/[^"]+\.(?:js|css))"')
SITE_PAGES = ["/", "/menu", "/stores", "/about", "/gallery", "/contact", "/franchise"]
customer_numbers = count(1)


def site_url(order_host: str) -> str:
    """The marketing site lives at the order app's address without "order."."""
    return order_host.replace("://order.", "://", 1)


class Visitor(HttpUser):
    abstract = True  # only the two kinds below are started
    wait_time = between(2, 6)

    def open_page(self, url: str, name: str) -> None:
        """An HTML page and the app files it loads (a first visit: no browser cache)."""
        response = self.client.get(url, name=name)
        for asset in set(ASSET.findall(response.text)):
            self.client.get(urljoin(url, asset), name=f"{name} files")

    def stores(self) -> list[dict]:
        return self.client.get("/api/v1/stores/", headers=LANGUAGE, name="API stores").json()

    def menu(self, store_slug: str) -> dict:
        menu = self.client.get(
            f"/api/v1/stores/{store_slug}/menu/", headers=LANGUAGE, name="API menu"
        ).json()
        # The photos a person sees while scrolling.
        images = [p["image"] for c in menu["categories"] for p in c["products"] if p["image"]]
        for image in random.sample(images, min(4, len(images))):
            self.client.get(image, name="photos")
        return menu


class Browser(Visitor):
    weight = 3

    @task
    def look_around(self) -> None:
        site = site_url(self.host)
        self.open_page(f"{site}/", "site page")
        self.wait()
        self.open_page(site + random.choice(SITE_PAGES), "site page")
        self.wait()
        self.open_page(f"{self.host}/", "order app")
        store = random.choice(self.stores())
        self.wait()
        self.menu(store["slug"])


class Customer(Visitor):
    weight = 1

    @task
    def place_an_order(self) -> None:
        number = next(customer_numbers)
        self.open_page(f"{self.host}/", "order app")
        self.stores()
        self.wait()

        # The customer types an address; the app asks which store delivers there.
        area = random.choice(list(AREAS.values()))
        lat = area[0] + random.uniform(-SPREAD_DEGREES, SPREAD_DEGREES)
        lng = area[1] + random.uniform(-SPREAD_DEGREES, SPREAD_DEGREES)
        check = self.client.get(
            "/api/v1/stores/delivery-check/",
            params={"lat": lat, "lng": lng},
            name="API delivery check",
        ).json()
        if check["delivers"]:
            store, fulfilment, payment = check["store"]["slug"], "delivery", "cash"
        else:  # nobody delivers there: pick up from the nearest store instead
            nearby = self.client.get(
                "/api/v1/stores/nearby/", params={"lat": lat, "lng": lng}, name="API nearby"
            ).json()
            store, fulfilment, payment = nearby[0]["slug"], "pickup", "pay_at_store"

        menu = self.menu(store)
        self.wait()

        # Fill the cart one item at a time; the app prices it after each change.
        lines = []
        for _ in range(random.randint(1, 3)):
            lines.append(cart_line(menu))
            self.client.post(
                f"/api/v1/stores/{store}/cart/quote/",
                json={"fulfilment": fulfilment, "lines": lines},
                headers=LANGUAGE,
                name="API cart quote",
            )
            self.wait()

        email = f"user-{number}@{EMAIL_DOMAIN}"
        self.client.post(
            "/api/v1/orders/quote/",
            json={"store": store, "fulfilment": fulfilment, "lines": lines, "email": email},
            headers=LANGUAGE,
            name="API checkout quote",
        )
        self.wait()

        order = {
            "idempotency_key": str(uuid.uuid4()),
            "store": store,
            "fulfilment": fulfilment,
            "payment_method": payment,
            "customer": {
                "name": f"Load test {number}",
                "email": email,
                # A phone per customer too: one may have at most 2 orders waiting.
                "phone": f"+30694{number:07d}",
            },
            "lines": lines,
            "notes": "LOAD TEST - not a real order",
        }
        if fulfilment == "delivery":
            order["delivery_address"] = {
                "street": "Load test",
                "street_number": "1",
                "floor": "0",
                "doorbell_name": "Load test",
                "city": "Athina",
                "postal_code": "17676",
                "latitude": lat,
                "longitude": lng,
            }
        with self.client.post(
            "/api/v1/orders/",
            json=order,
            headers=LANGUAGE,
            name="API place order",
            catch_response=True,
        ) as response:
            if response.status_code != 201:
                response.failure(f"{response.status_code}: {response.text[:200]}")
                return
            public_id = response.json()["public_id"]

        # The confirmation page, then the tracking page refreshing a few times.
        for _ in range(3):
            self.client.get(f"/api/v1/orders/{public_id}/", headers=LANGUAGE, name="API order")
            self.client.get(
                "/api/v1/orders/recent/", params={"ids": public_id}, name="API recent orders"
            )
            self.wait()


def cart_line(menu: dict) -> dict:
    """A random available product with the choices the app would pre-select."""
    products = [
        product
        for category in menu["categories"]
        for product in category["products"]
        if product["is_available"]
    ]
    while True:
        product = random.choice(products)
        choices = default_choices(product["modifier_groups"])
        if choices is not None:
            return {
                "product_id": product["id"],
                "quantity": random.randint(1, 2),
                "choices": choices,
            }


def default_choices(groups: list[dict]) -> list[dict] | None:
    """For each required group its default (or first available) option, and so on
    inside that option's own groups. None if a required group has nothing left."""
    choices = []
    for group in groups:
        if group["min_choices"] < 1:
            continue
        available = [m for m in group["modifiers"] if m["is_available"]]
        if len(available) < group["min_choices"]:
            return None
        picked = [m for m in available if m["is_default"]][: group["min_choices"]]
        picked += [m for m in available if m not in picked][: group["min_choices"] - len(picked)]
        for modifier in picked:
            children = default_choices(modifier["groups"])
            if children is None:
                return None
            choices.append({"modifier_id": modifier["id"], "children": children})
    return choices
