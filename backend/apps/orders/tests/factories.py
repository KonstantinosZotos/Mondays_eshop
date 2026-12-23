"""Create orders directly (without the checkout API) for tests of what happens next."""

from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from django.utils import timezone

from apps.catalog.tests.factories import make_product
from apps.orders.models import Order, OrderEvent, OrderItem
from apps.stores.models import Store
from apps.stores.tests.factories import make_store


def make_order(*, store: Store | None = None, fulfilment: str = "delivery", **fields) -> Order:
    store = store or make_store(slug=f"store-{uuid4().hex[:6]}")
    product = make_product()
    now = fields.pop("placed_at", timezone.now())
    order = Order.objects.create(
        number=fields.pop("number", str(200000 + Order.objects.count())),
        idempotency_key=str(uuid4()),
        store=store,
        fulfilment=fulfilment,
        language=fields.pop("language", "el"),
        customer_name="Maria P",
        customer_email=fields.pop("customer_email", "maria@example.com"),
        customer_phone="+306912345678",
        delivery_street="Ermou" if fulfilment == "delivery" else "",
        delivery_street_number="10" if fulfilment == "delivery" else "",
        delivery_floor="2" if fulfilment == "delivery" else "",
        delivery_doorbell_name="Papadopoulou" if fulfilment == "delivery" else "",
        delivery_city="Athina" if fulfilment == "delivery" else "",
        placed_at=now,
        accept_by=fields.pop("accept_by", now + timedelta(minutes=10)),
        subtotal=fields.pop("subtotal", Decimal("3.00")),
        total=fields.pop("total", Decimal("3.00")),
        payment_method="cash" if fulfilment == "delivery" else "pay_at_store",
        **fields,
    )
    OrderItem.objects.create(
        order=order,
        product=product,
        product_sku=product.sku,
        product_name="Φρέντο Εσπρέσο",
        unit_price=Decimal("3.00"),
        quantity=1,
        vat_rate=13,
        line_total=Decimal("3.00"),
    )
    OrderEvent.objects.create(order=order, event_type=OrderEvent.Type.PLACED, to_status="pending")
    return order
