"""manage.py delete_load_test_orders: cleaning up after the load test."""

import pytest
from django.core.management import call_command
from django.db import connection

from apps.orders.models import Order

from .factories import make_order

pytestmark = pytest.mark.django_db


def next_sequence_value() -> int:
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval('orders_order_number_seq')")
        return cursor.fetchone()[0]


def test_deletes_only_load_test_orders_and_continues_after_the_last_real_one():
    real = make_order(number="100001", customer_email="maria@example.com")
    make_order(number="100002", customer_email="user-1@loadtest.invalid")
    make_order(number="100003", customer_email="user-2@loadtest.invalid")

    call_command("delete_load_test_orders")

    assert list(Order.objects.all()) == [real]
    assert next_sequence_value() == 100002


def test_with_no_real_orders_numbering_starts_again_at_the_beginning():
    make_order(number="100007", customer_email="user-1@loadtest.invalid")

    call_command("delete_load_test_orders")

    assert not Order.objects.exists()
    assert next_sequence_value() == 100001
