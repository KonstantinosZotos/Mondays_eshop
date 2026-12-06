from django.core.management.base import BaseCommand
from django.db import connection, transaction

from apps.orders.models import Order

# The load test (loadtest/locustfile.py) places its orders with emails at this
# domain. ".invalid" is reserved for tests: no email can ever be delivered there.
LOAD_TEST_EMAIL_DOMAIN = "@loadtest.invalid"
FIRST_ORDER_NUMBER = 100001  # where the sequence starts (orders migration 0001)


class Command(BaseCommand):
    help = (
        "Delete the orders placed by the load test (customer emails ending in "
        f"{LOAD_TEST_EMAIL_DOMAIN}) and continue the order numbers after the last real "
        "order, so the test leaves no gap. Run it before turning email back on: the "
        "test orders' queued emails then find no order and send nothing."
    )

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        orders = Order.objects.filter(customer_email__endswith=LOAD_TEST_EMAIL_DOMAIN)
        count = orders.count()
        orders.delete()  # items, events and email logs go with them

        numbers = Order.objects.values_list("number", flat=True)
        last = max((int(number) for number in numbers if number.isdigit()), default=0)
        next_number = max(last + 1, FIRST_ORDER_NUMBER)
        with connection.cursor() as cursor:
            # false: the next nextval() returns next_number itself
            cursor.execute("SELECT setval('orders_order_number_seq', %s, false)", [next_number])

        self.stdout.write(f"{count} load test order(s) deleted; the next order is #{next_number}.")
