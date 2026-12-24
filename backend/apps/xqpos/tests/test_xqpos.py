"""Sending accepted orders to xqpos. xqpos itself is never called: client.send/load are replaced."""

import io
import urllib.error
from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.gis.geos import Point
from django.tasks import default_task_backend
from django.utils import timezone

from apps.catalog.tests.factories import make_freddo, make_product
from apps.orders import workflow
from apps.orders.models import OrderDiscount, OrderItem, OrderItemModifier
from apps.orders.tests.factories import make_order
from apps.stores.tests.factories import make_store
from apps.xqpos import client, services
from apps.xqpos.models import PosOrder
from apps.xqpos.payload import order_payload, unsendable_items

pytestmark = pytest.mark.django_db
S = PosOrder.Status


@pytest.fixture
def store():
    return make_store(slug="mondays-kallithea", sends_to_xqpos=True)


@pytest.fixture
def keys(monkeypatch):
    monkeypatch.setenv("XQPOS_KALLITHEA_X4ID", "x4id")
    monkeypatch.setenv("XQPOS_KALLITHEA_APIKEY", "key")


class FakeXqpos:
    """Stands in for client.send / client.load_by_ref and records the calls."""

    def __init__(self, monkeypatch, *, send=None, load=None):
        self.sent, self.loaded = [], []
        self._send, self._load = send, load
        monkeypatch.setattr(client, "send", self.send)
        monkeypatch.setattr(client, "load_by_ref", self.load_by_ref)

    def send(self, store, payload):
        self.sent.append(payload)
        if isinstance(self._send, Exception):
            raise self._send
        return self._send or {"id": "ABC123", "nr": "17", "status": "PENDING"}

    def load_by_ref(self, store, ref):
        self.loaded.append(ref)
        return self._load


def sendable_order(store, *, sku="FC016", taxed=True, **fields):
    """An accepted order of one product with a real xqpos code."""
    fulfilment = fields.pop("fulfilment", "delivery")
    order = make_order(store=store, fulfilment=fulfilment, status="accepted")
    for name, value in fields.items():  # fields make_order sets itself
        setattr(order, name, value)
    order.save()
    item = order.items.get()
    item.product_sku = sku
    item.save()
    item.product.includes_environmental_tax = taxed
    item.product.save()
    return order


def queued(order, **fields) -> PosOrder:
    return PosOrder.objects.create(order=order, **fields)


# --- What is sent ------------------------------------------------------------------------


def test_payload_of_a_delivery_order(store):
    order = sendable_order(store, delivery_notes="Ring twice", customer_notes="No straw")
    order.delivery_location = Point(23.7, 37.95, srid=4326)
    order.save()

    payload = order_payload(order)

    assert payload["ref"] == order.number
    assert payload["module"] == "DELI"
    assert payload["custid"] == "WEB6912345678"
    assert payload["custphone"] == "6912345678"
    assert payload["custname"] == "Maria P"
    assert payload["addraddress"] == "Ermou 10, Athina"
    assert payload["addrapartment"] == "Όροφος 2 · Κουδούνι Papadopoulou"
    assert payload["addrlat"] == "37.9500000"
    assert payload["inst"] == "Διανομέας: Ring twice | No straw"
    assert payload["pay"] == "CASH"
    # €3.00 includes the €0.10 environmental tax, which xqpos adds by itself.
    assert payload["items"] == [{"kind": "I", "id": "FC016", "q": "1", "v": "2.90"}]
    assert payload["total"] == "3.00"


def test_payload_of_a_pickup_order_without_environmental_tax(store):
    order = sendable_order(store, fulfilment="pickup", taxed=False)

    payload = order_payload(order)

    assert payload["module"] == "AWAY"
    assert "addraddress" not in payload
    assert "inst" not in payload
    assert payload["items"][0]["v"] == "3.00"


def test_options_go_as_text_lines_under_their_product(store):
    freddo = make_freddo(store)
    order = sendable_order(store)
    item = order.items.get()
    item.notes = "Πολύ ζεστό"
    item.save()
    for name in ("Medium", "Oat milk"):
        OrderItemModifier.objects.create(
            order_item=item,
            modifier=freddo.option(name),
            group_name="g",
            modifier_name=name,
            price=Decimal("0"),
        )
    syrup = OrderItemModifier.objects.create(
        order_item=item,
        modifier=freddo.option("Syrup"),
        group_name="g",
        modifier_name="Σιρόπι",
        price=Decimal("0.30"),
    )
    OrderItemModifier.objects.create(
        order_item=item,
        parent=syrup,
        modifier=freddo.option("Caramel"),
        group_name="g",
        modifier_name="Καραμέλα",
        price=Decimal("0"),
    )

    lines = order_payload(order)["items"]

    assert [line.get("name") for line in lines[1:]] == [
        "Medium",
        "Oat milk",
        "Σιρόπι: Καραμέλα",
        "Πολύ ζεστό",
    ]
    assert all(line["kind"] == "M" for line in lines[1:])


def discounted(order, amount, description="Έκπτωση 10%", **fields):
    OrderDiscount.objects.create(
        order=order, source="automatic", description=description, amount=Decimal(amount), **fields
    )
    return order


def test_discounts_go_into_the_prices_but_free_delivery_and_the_fee_stay_out(store):
    order = sendable_order(
        store, subtotal=Decimal("3.00"), delivery_fee=Decimal("1.50"), total=Decimal("2.40")
    )
    discounted(order, "0.60", description="-20%")
    discounted(order, "1.50", description="Free delivery", applies_to_delivery=True)

    payload = order_payload(order)

    # 3.00 - 0.60; the fee and its discount aren't in xqpos. The lines add up to
    # the total (2.30 + the 0.10 tax xqpos adds), so xqpos adds no discount line.
    assert payload["total"] == "2.40"
    assert payload["items"] == [{"kind": "I", "id": "FC016", "q": "1", "v": "2.30"}]
    assert payload["inst"] == "-20% -0.60€ | Κόστος παράδοσης 1.50€ · Σύνολο 2.40€"


def test_a_discount_is_shared_over_the_units_without_the_environmental_tax(store):
    # Order 100006: 2 teas at €2.20 (with the €0.10 tax), 10% off = €0.42.
    order = sendable_order(store, sku="FC075", subtotal=Decimal("4.40"), total=Decimal("3.98"))
    order.items.update(unit_price=Decimal("2.20"), quantity=2, line_total=Decimal("4.40"))
    discounted(order, "0.42")

    payload = order_payload(order)

    assert payload["items"] == [{"kind": "I", "id": "FC075", "q": "2", "v": "1.89"}]
    assert payload["total"] == "3.98"  # 2 × (1.89 + 0.10)
    assert payload["inst"] == "Έκπτωση 10% -0.42€"


def test_a_cent_that_doesnt_divide_splits_the_line_keeping_its_texts(store):
    order = sendable_order(store, subtotal=Decimal("4.40"), total=Decimal("3.97"))
    order.items.update(
        unit_price=Decimal("2.20"), quantity=2, line_total=Decimal("4.40"), notes="Χωρίς ζάχαρη"
    )
    discounted(order, "0.43")

    lines = order_payload(order)["items"]

    assert lines == [
        {"kind": "I", "id": "FC016", "q": "1", "v": "1.89"},
        {"kind": "M", "name": "Χωρίς ζάχαρη"},
        {"kind": "I", "id": "FC016", "q": "1", "v": "1.88"},
        {"kind": "M", "name": "Χωρίς ζάχαρη"},
    ]


def test_a_discount_is_shared_by_price_and_always_adds_up(store):
    order = sendable_order(store, subtotal=Decimal("6.50"), total=Decimal("5.50"))
    OrderItem.objects.create(  # €3.50, no environmental tax
        order=order,
        product=make_product(includes_environmental_tax=False),
        product_sku="000075",
        product_name="Σοκολάτα",
        unit_price=Decimal("3.50"),
        quantity=1,
        vat_rate=13,
        line_total=Decimal("3.50"),
    )
    discounted(order, "1.00", description="Κουπόνι")

    payload = order_payload(order)

    prices = [Decimal(line["v"]) * int(line["q"]) for line in payload["items"]]
    # 2.90 and 3.50 share €1.00 as 0.45 and 0.55; with the 0.10 tax: 5.50.
    assert prices == [Decimal("2.45"), Decimal("2.95")]
    assert sum(prices) + Decimal("0.10") == Decimal(payload["total"])


def test_card_on_delivery_is_written_in_the_notes(store):
    order = sendable_order(store, payment_method="card_on_delivery")
    assert "ΚΑΡΤΑ" in order_payload(order)["inst"]


@pytest.mark.parametrize("sku", ["NEW-047", "WOO-OPT-1", ""])
def test_products_without_a_code_cant_be_sent(store, sku):
    order = sendable_order(store, sku=sku)
    assert unsendable_items(order) == ["Φρέντο Εσπρέσο"]


def with_size(order, size_code, name="XLarge"):
    """The customer's size option on the order's product, as checkout saves it."""
    item = order.items.get()
    OrderItemModifier.objects.create(
        order_item=item,
        modifier=make_freddo(order.store).option("Medium"),
        modifier_sku=size_code,
        group_name="Μέγεθος",
        modifier_name=name,
        price=Decimal("1.00"),
    )
    return order


def test_sized_products_go_with_the_size_in_di_and_not_as_text(store):
    order = with_size(sendable_order(store, sku="FC005"), "WOO-OPT-3850")  # XLarge

    lines = order_payload(order)["items"]

    # As xqpos support showed: the parent code, and the size's child code in "di".
    assert lines == [{"kind": "I", "id": "FC005", "q": "1", "v": "2.90", "di": "000065"}]
    assert unsendable_items(order) == []


@pytest.mark.parametrize(
    ("sku", "size_code", "child"),
    [
        ("FC005", "WOO-OPT-3849", "000064"),  # Διπλός -> ΔΙΠΛΟΣ
        ("FC021", "WOO-OPT-4011", "000156"),  # 400ml -> ΚΑΝΟΝΙΚΟΣ
        ("FC021", "WOO-OPT-4012", "000157"),  # 500ml -> XL
        ("000073", "WOO-OPT-6684", "000234"),  # Frappe XL -> 2Χ ΦΡΑΠΕ
    ],
)
def test_each_size_option_finds_its_child_code(store, sku, size_code, child):
    order = with_size(sendable_order(store, sku=sku), size_code)
    assert order_payload(order)["items"][0]["di"] == child


def test_a_sized_product_without_a_size_choice_goes_as_the_regular_size(store):
    order = sendable_order(store, sku="FC014")  # Φίλτρου
    assert order_payload(order)["items"][0]["di"] == "000141"


def test_the_make_your_own_juice_has_its_own_size_choice(store):
    order = with_size(sendable_order(store, sku="FC031"), "MYJUICE-500", name="500ml")
    line = order_payload(order)["items"][0]
    assert (line["id"], line["di"]) == ("FC031", "000175")  # XL ΦΤΙΑΞΕ ΤΟ ΧΥΜΟ


def test_other_products_have_no_size(store):
    assert "di" not in order_payload(sendable_order(store))["items"][0]


# --- When it is sent -----------------------------------------------------------------------


def test_accepting_queues_the_order_when_the_store_sends_to_xqpos(
    store, django_capture_on_commit_callbacks
):
    order = make_order(store=store)
    default_task_backend.clear()

    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_accept(order=order, actor=None, minutes=15)

    assert order.pos.status == S.QUEUED
    assert [r.task.name for r in default_task_backend.results].count("send_to_xqpos") == 1


def test_stores_that_dont_send_queue_nothing(django_capture_on_commit_callbacks):
    order = make_order(store=make_store(slug="mondays-tavros"))

    with django_capture_on_commit_callbacks(execute=True):
        workflow.order_accept(order=order, actor=None, minutes=15)

    assert not PosOrder.objects.exists()


# --- Sending -------------------------------------------------------------------------------


def test_a_sent_order_keeps_the_xqpos_id_and_number(store, monkeypatch):
    xqpos = FakeXqpos(monkeypatch)
    order = sendable_order(store)
    queued(order)

    pos = services.pos_order_send(order_id=order.id)

    assert (pos.status, pos.xqpos_id, pos.xqpos_number) == (S.SENT, "ABC123", "17")
    assert pos.sent_at is not None
    assert xqpos.loaded == []  # first attempt: nothing to check


def test_orders_with_products_xqpos_cant_take_are_left_for_staff(store, monkeypatch):
    xqpos = FakeXqpos(monkeypatch)
    order = sendable_order(store, sku="NEW-047")
    queued(order)

    pos = services.pos_order_send(order_id=order.id)

    assert (pos.status, pos.error) == (S.MANUAL, "Φρέντο Εσπρέσο")
    assert xqpos.sent == []


def test_when_xqpos_doesnt_answer_it_tries_again_later_then_gives_up(
    store, monkeypatch, django_capture_on_commit_callbacks
):
    FakeXqpos(monkeypatch, send=client.XqposError("HTTP 502", retry=True))
    order = sendable_order(store)
    pos = queued(order)
    default_task_backend.clear()

    for attempt in range(1, 5):
        with django_capture_on_commit_callbacks(execute=True):
            pos = services.pos_order_send(order_id=order.id)
        assert (pos.status, pos.attempts) == (S.QUEUED, attempt)
    retries = [r for r in default_task_backend.results if r.task.name == "send_to_xqpos"]
    assert len(retries) == 4 and all(r.task.run_after for r in retries)

    pos = services.pos_order_send(order_id=order.id)
    assert (pos.status, pos.attempts, pos.error) == (S.FAILED, 5, "HTTP 502")


def test_an_order_xqpos_refuses_fails_at_once(store, monkeypatch):
    FakeXqpos(monkeypatch, send=client.XqposError("[#1080] json parsing error", retry=False))
    order = sendable_order(store)
    queued(order)

    pos = services.pos_order_send(order_id=order.id)

    assert (pos.status, pos.attempts) == (S.FAILED, 1)


def test_after_a_failed_attempt_it_checks_xqpos_first_and_never_sends_twice(store, monkeypatch):
    xqpos = FakeXqpos(monkeypatch, load={"id": "OLD1", "nr": "9", "status": "PENDING"})
    order = sendable_order(store)
    queued(order, attempts=1)

    pos = services.pos_order_send(order_id=order.id)

    assert xqpos.loaded == [order.number]
    assert xqpos.sent == []
    assert (pos.status, pos.xqpos_id) == (S.SENT, "OLD1")


def test_after_a_failed_attempt_it_sends_if_xqpos_has_no_such_order(store, monkeypatch):
    xqpos = FakeXqpos(monkeypatch, load=None)
    order = sendable_order(store)
    queued(order, attempts=1)

    pos = services.pos_order_send(order_id=order.id)

    assert len(xqpos.sent) == 1
    assert pos.status == S.SENT


def test_only_queued_orders_are_sent(store, monkeypatch):
    xqpos = FakeXqpos(monkeypatch)
    order = sendable_order(store)
    queued(order, status=S.SENT)

    assert services.pos_order_send(order_id=order.id) is None
    assert xqpos.sent == []


def test_orders_cancelled_before_sending_are_not_sent(store, monkeypatch):
    xqpos = FakeXqpos(monkeypatch)
    order = sendable_order(store)
    order.status = "cancelled"
    order.save()
    queued(order)

    pos = services.pos_order_send(order_id=order.id)

    assert pos.status == S.FAILED
    assert xqpos.sent == []


# --- Sending again ---------------------------------------------------------------------------


def test_staff_can_send_again_an_order_that_failed(store, django_capture_on_commit_callbacks):
    order = sendable_order(store)
    queued(order, status=S.FAILED, attempts=5)

    with django_capture_on_commit_callbacks(execute=True):
        pos = services.pos_order_retry(order=order)

    assert pos.status == S.QUEUED


def test_a_sending_that_was_cut_off_can_be_sent_again_and_is_checked_first(store):
    order = sendable_order(store)
    pos = queued(order, status=S.SENDING)
    PosOrder.objects.filter(pk=pos.pk).update(updated_at=timezone.now() - timedelta(minutes=6))

    pos = services.pos_order_retry(order=order)

    assert (pos.status, pos.attempts) == (S.QUEUED, 1)


@pytest.mark.parametrize("status", [S.SENT, S.MANUAL, S.QUEUED, S.SENDING])
def test_nothing_to_send_again(store, status):
    order = sendable_order(store)
    queued(order, status=status)

    with pytest.raises(services.PosRetryError):
        services.pos_order_retry(order=order)


# --- The API client --------------------------------------------------------------------------


def http_error(code, body):
    return urllib.error.HTTPError("url", code, "error", {}, io.BytesIO(body.encode()))


def test_the_store_keys_come_from_the_environment(monkeypatch):
    store = make_store(slug="mondays-agia-paraskevi")
    monkeypatch.setenv("XQPOS_AGIA_PARASKEVI_X4ID", " id ")
    monkeypatch.setenv("XQPOS_AGIA_PARASKEVI_APIKEY", "key")
    assert client.credentials(store) == ("id", "key")


def test_no_keys_no_call(store, monkeypatch):
    monkeypatch.delenv("XQPOS_KALLITHEA_X4ID", raising=False)
    with pytest.raises(client.XqposError) as error:
        client.call(store, "test")
    assert error.value.retry is False


def test_requests_carry_the_keys_and_greek_as_utf8(store, keys, monkeypatch):
    seen = {}

    def urlopen(request, timeout):
        seen["request"] = request
        return io.BytesIO(b'{"id": "1"}')

    monkeypatch.setattr(client.urllib.request, "urlopen", urlopen)

    assert client.send(store, {"items": [{"kind": "M", "name": "Βρώμης"}]}) == {"id": "1"}
    request = seen["request"]
    assert request.full_url.endswith("?send?exit")
    assert request.get_header("X4id") == "x4id" and request.get_header("Apikey") == "key"
    assert "Βρώμης".encode() in request.data


@pytest.mark.parametrize(
    "error, retry",
    [
        (http_error(502, "Bad gateway"), True),
        (http_error(420, "[#1080] json parsing error"), False),
        (http_error(403, "denied"), False),
        (urllib.error.URLError("timed out"), True),
    ],
)
def test_which_errors_are_worth_trying_again(store, keys, monkeypatch, error, retry):
    def urlopen(request, timeout):
        raise error

    monkeypatch.setattr(client.urllib.request, "urlopen", urlopen)

    with pytest.raises(client.XqposError) as raised:
        client.send(store, {})
    assert raised.value.retry is retry


def test_load_answers_none_when_xqpos_has_no_such_order(store, keys, monkeypatch):
    def urlopen(request, timeout):
        raise http_error(420, "[#1060] The order is not accessible")

    monkeypatch.setattr(client.urllib.request, "urlopen", urlopen)

    assert client.load_by_ref(store, "100245") is None
