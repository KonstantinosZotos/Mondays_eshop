"""
An order as xqpos wants it (the EDS "order object"). Pure functions of the
saved order, so every rule is easy to test without calling xqpos.

- Products go with their xqpos code (the order's product_sku) and OUR price
  ("v"), so prices, offers and options are always the site's. xqpos adds the
  environmental tax by itself, so it is taken off where our price includes it.
- Sized products (coffees ΔΙΠΛΟΣ/ΤΕΤΡΑΠΛΟΣ, juices ΚΑΝΟΝΙΚΟΣ/XL) go as the
  parent code with the size's child code in "di", as xqpos support showed
  (2026-12-24). xqpos then prints the size under the product itself.
- Other options and item notes go as text lines under the product: the price
  already includes them, and the staff read them on the POS ticket.
- Discounts (coupons, points, free items) are taken off the products' prices,
  so the lines add up exactly to "total", what the customer pays for the
  products. (A lower "total" would make xqpos add a discount line itself, and
  xqpos refuses that with #1040.) The discount is written in the notes.
- The delivery fee has no item in xqpos, so it goes in the notes.
"""

import re
from collections import Counter
from decimal import Decimal

from apps.catalog.cart import Fulfilment
from apps.catalog.pricing import xqpos_unit_price
from apps.orders.models import Order, OrderItem, PaymentMethod

# Products xqpos sells only in a size, with each size's child code: (regular, large).
# From the export's ΜΕΛΗ file (and the same in xqpos's own menu data).
SIZE_CHILDREN = {
    "000005": ("000073", "000074"),  # Flat white: ΔΙΠΛΟΣ, ΤΕΤΡΑΠΛΟΣ
    "000009": ("000067", "000068"),  # Espresso americano
    "000010": ("000070", "000071"),  # Espresso on the rocks
    "000021": ("000058", "000059"),  # Espresso macchiato
    "000073": ("000233", "000234"),  # Frappe: ΦΡΑΠΕ, 2Χ ΦΡΑΠΕ
    "000074": ("000236", "000237"),  # Nes: ΝΕΣ, 2Χ ΝΕΣ
    "FC002": ("000061", "000062"),  # Espresso
    "FC004": ("000132", "000133"),  # Cappuccino
    "FC005": ("000064", "000065"),  # Freddo espresso
    "FC006": ("000129", "000130"),  # Freddo cappuccino
    "FC007": ("000135", "000136"),  # Latte
    "FC008": ("000138", "000139"),  # Freddo latte
    "FC014": ("000141", "000142"),  # Φίλτρου (no size on the site: always ΔΙΠΛΟΣ)
    "FC021": ("000156", "000157"),  # Green island: ΚΑΝΟΝΙΚΟΣ, XL
    "FC022": ("000162", "000163"),  # Morning sun
    "FC023": ("000147", "000148"),  # Beetroot love
    "FC024": ("000153", "000154"),  # Golden coast
    "FC025": ("000144", "000145"),  # Banana bay
    "FC026": ("000168", "000169"),  # Sweet kiss
    "FC027": ("000171", "000172"),  # Vitamin beam
    "FC028": ("000150", "000151"),  # Ginger witch
    "FC029": ("000159", "000160"),  # Horn drill
    "FC030": ("000165", "000166"),  # Sun ember
    "FC031": ("000174", "000175"),  # Φτιάξτε το δικό σας χυμό
    "FC069": ("000177", "000178"),  # Φυσικός χυμός πορτοκάλι
}
# The site's size options, by their code (the same in every language).
# Regular: Διπλός, Κανονικός, 400ml, 400ml of «Φτιάξτε το δικό σας χυμό».
# Large: XLarge, XL, 500ml, 500ml of «Φτιάξτε το δικό σας χυμό».
REGULAR_SIZE = frozenset({"WOO-OPT-3849", "WOO-OPT-6683", "WOO-OPT-4011", "MYJUICE-400"})
LARGE_SIZE = frozenset({"WOO-OPT-3850", "WOO-OPT-6684", "WOO-OPT-4012", "MYJUICE-500"})

# Codes that are ours, not xqpos's: temporary codes of new products and options.
TEMPORARY_CODE = re.compile(r"^(NEW-|WOO)")

PAYMENT_NOTE = {
    PaymentMethod.CARD_ON_DELIVERY: "ΠΛΗΡΩΜΗ ΜΕ ΚΑΡΤΑ ΣΤΗΝ ΠΑΡΑΔΟΣΗ",
}


def unsendable_items(order: Order) -> list[str]:
    """The names of the products xqpos can't take (no xqpos code yet)."""
    names = []
    for item in order.items.all():
        sku = item.product_sku.strip()
        if not sku or TEMPORARY_CODE.match(sku):
            names.append(item.product_name)
    return list(dict.fromkeys(names))  # each name once, in order


def order_payload(order: Order) -> dict:
    """The JSON body for send (call unsendable_items first)."""
    items = list(order.items.all())
    payload = {
        "ref": order.number,
        "module": "DELI" if order.fulfilment == Fulfilment.DELIVERY else "AWAY",
        "total": _money(products_total(order)),
        "custid": f"WEB{_phone(order.customer_phone)}",
        "custname": order.customer_name,
        "custphone": _phone(order.customer_phone),
        "pay": "CASH",  # no online payments yet: paid at the door or in the store
        "inst": _notes(order),
        "items": [
            line
            for item, discounts in zip(items, _discount_per_unit(order, items), strict=True)
            for line in _item_lines(item, discounts)
        ],
    }
    if order.fulfilment == Fulfilment.DELIVERY:
        payload["addraddress"] = ", ".join(
            part
            for part in (
                f"{order.delivery_street} {order.delivery_street_number}".strip(),
                f"{order.delivery_city} {order.delivery_postal_code}".strip(),
            )
            if part
        )
        payload["addrapartment"] = " · ".join(
            part
            for part in (
                f"Όροφος {order.delivery_floor}" if order.delivery_floor else "",
                f"Κουδούνι {order.delivery_doorbell_name}" if order.delivery_doorbell_name else "",
            )
            if part
        )
        if order.delivery_location:
            payload["addrlat"] = f"{order.delivery_location.y:.7f}"
            payload["addrlng"] = f"{order.delivery_location.x:.7f}"
    if not payload["inst"]:
        del payload["inst"]
    return payload


def products_total(order: Order) -> Decimal:
    """What the customer pays for the products: the total without delivery fee and its discounts."""
    return order.subtotal - _item_discount(order)


def _item_discount(order: Order) -> Decimal:
    """The discounts on the products (not free delivery: the fee isn't in xqpos)."""
    return sum(
        (d.amount for d in order.discounts.all() if not d.applies_to_delivery), Decimal("0.00")
    )


def _unit_price(item: OrderItem) -> Decimal:
    """Our unit price without the environmental tax, which xqpos adds by itself."""
    return xqpos_unit_price(
        item.unit_price, includes_environmental_tax=item.product.includes_environmental_tax
    )


def _discount_per_unit(order: Order, items: list[OrderItem]) -> list[list[int]]:
    """
    The order's product discount, in cents, shared over every unit in proportion
    to its price (the environmental tax is never discounted). Rounding leftovers
    go one cent at a time to the units closest to the next cent, so the shares
    always add up to the discount exactly. One list per item, one share per unit.
    """
    prices = [round(_unit_price(item) * 100) for item in items]
    units = [(i, prices[i]) for i, item in enumerate(items) for _ in range(item.quantity)]
    worth = sum(price for _, price in units)
    discount = min(round(_item_discount(order) * 100), worth)
    if not discount:
        return [[0] * item.quantity for item in items]
    exact = [discount * price for _, price in units]
    shares = [value // worth for value in exact]
    leftover = discount - sum(shares)
    closest = sorted(range(len(units)), key=lambda u: -(exact[u] % worth))
    for u in closest[:leftover]:
        shares[u] += 1
    per_item: list[list[int]] = [[] for _ in items]
    for (i, _), share in zip(units, shares, strict=True):
        per_item[i].append(share)
    return per_item


def _item_lines(item: OrderItem, discounts: list[int]) -> list[dict]:
    """
    The product's line and its text lines. If a cent of discount doesn't divide
    over the quantity (2 × €2.10 less €0.43), the units go as two lines (1 × €1.88,
    1 × €1.89), each with its text, so the sum stays exact.
    """
    price = round(_unit_price(item) * 100)
    code, size = _code_and_size(item)
    texts = []
    modifiers = list(item.modifiers.all())
    top_level = (m for m in modifiers if m.parent_id is None)
    for modifier in (m for m in top_level if m.modifier_sku not in REGULAR_SIZE | LARGE_SIZE):
        children = [m.modifier_name for m in modifiers if m.parent_id == modifier.id]
        texts.append(
            f"{modifier.modifier_name}: {', '.join(children)}"
            if children
            else modifier.modifier_name
        )
    if item.notes:
        texts.append(item.notes)
    lines = []
    for discount, quantity in sorted(Counter(discounts).items()):
        unit = Decimal(price - discount) / 100
        line = {"kind": "I", "id": code, "q": str(quantity), "v": _money(unit)}
        if size:
            line["di"] = size
        lines.append(line)
        lines.extend({"kind": "M", "name": text} for text in texts)
    return lines


def _code_and_size(item: OrderItem) -> tuple[str, str]:
    """The xqpos code, and the size's child code for sized products ("" if none)."""
    sku = item.product_sku.strip()
    if sku not in SIZE_CHILDREN:
        return sku, ""
    regular, large = SIZE_CHILDREN[sku]
    chosen = {m.modifier_sku for m in item.modifiers.all()}
    return sku, large if chosen & LARGE_SIZE else regular


def _notes(order: Order) -> str:
    parts = [
        PAYMENT_NOTE.get(order.payment_method, ""),
        *(
            f"{d.description} -{_money(d.amount)}€"  # e.g. "Έκπτωση 10% -0.42€"
            for d in order.discounts.all()
            if not d.applies_to_delivery
        ),
        f"Κόστος παράδοσης {_money(order.delivery_fee)}€ · Σύνολο {_money(order.total)}€"
        if order.delivery_fee
        else "",
        f"Διανομέας: {order.delivery_notes}" if order.delivery_notes else "",
        order.customer_notes,
    ]
    return " | ".join(part.strip() for part in parts if part and part.strip())


def _phone(phone: str) -> str:
    """+306912345678 -> 6912345678 (Greek numbers as people type them)."""
    digits = re.sub(r"\D", "", phone)
    return digits[2:] if digits.startswith("30") and len(digits) == 12 else digits


def _money(value: Decimal) -> str:
    return f"{value:.2f}"
