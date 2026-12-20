"""Order emails: which ones go out, in which language, with what, and the log."""

from unittest import mock

import pytest
from django.core import mail
from django.tasks import default_task_backend

from apps.notifications.models import EmailLog
from apps.notifications.services import send_order_email
from apps.orders import workflow
from apps.orders.signals import order_placed
from apps.orders.tests.factories import make_order

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _clear_tasks():
    default_task_backend.clear()


def queued_templates() -> list[str]:
    return [r.args[1] for r in default_task_backend.results if r.task.name == "send_order_email"]


@pytest.fixture
def staff(django_user_model):
    return django_user_model.objects.create_user(email="staff@mondayscafe.gr", password="x")


def test_events_queue_the_right_emails(staff, django_capture_on_commit_callbacks):
    order = make_order()
    with django_capture_on_commit_callbacks(execute=True):
        order_placed.send(sender=type(order), order=order)
        workflow.order_accept(order=order, actor=staff, minutes=20)
        workflow.order_mark_out_for_delivery(order=order, actor=staff)  # no email
        workflow.order_complete(order=order, actor=staff)  # no email

    assert queued_templates() == ["order_received", "order_accepted"]


@pytest.mark.parametrize(
    ("language", "subject", "text"),
    [
        ("el", "Monday's · Η παραγγελία #200000 έγινε δεκτή", "Αναμενόμενη παράδοση γύρω στις"),
        ("en", "Monday's · Order #200000 accepted", "Expected delivery around"),
    ],
)
def test_accepted_email_in_the_customers_language(staff, language, subject, text):
    order = make_order(number="200000", language=language)
    workflow.order_accept(order=order, actor=staff, minutes=20)

    send_order_email(order_id=order.id, template="order_accepted")

    email = mail.outbox[0]
    assert email.subject == subject
    assert email.to == ["maria@example.com"]
    assert text in email.body
    html = email.alternatives[0][0]
    assert f"/order/{order.public_id}" in html  # the tracking link
    assert "Φρέντο Εσπρέσο" in html  # the items (always Greek names)


def test_emails_show_the_discounts():
    order = make_order(language="en")
    order.discounts.create(source="coupon", code="SUMMER10", description="x", amount="0.30")
    order.discounts.create(source="points", description="100 πόντοι", amount="5.00")

    send_order_email(order_id=order.id, template="order_received")

    assert "Coupon SUMMER10: −0.30 €" in mail.outbox[0].body
    assert "Points: −5.00 €" in mail.outbox[0].body  # in the customer's language
    assert "−0.30 €" in mail.outbox[0].alternatives[0][0]


def test_emails_show_a_products_note():
    order = make_order(language="en")
    order.items.update(notes="No ice")

    send_order_email(order_id=order.id, template="order_received")

    assert "«No ice»" in mail.outbox[0].body
    assert "«No ice»" in mail.outbox[0].alternatives[0][0]


def test_rejected_email_includes_the_reason(staff):
    order = make_order(language="en")
    workflow.order_reject(order=order, actor=staff, reason="We're out of milk")

    send_order_email(order_id=order.id, template="order_rejected")

    assert "We're out of milk" in mail.outbox[0].body


def test_emails_are_logged(staff):
    order = make_order()

    send_order_email(order_id=order.id, template="order_received")

    log = EmailLog.objects.get()
    assert (log.status, log.template, log.recipient) == (
        "sent",
        "order_received",
        "maria@example.com",
    )
    assert log.sent_at is not None


def test_a_failed_email_is_logged_as_failed():
    order = make_order()

    with mock.patch(
        "django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("SMTP down")
    ):
        with pytest.raises(OSError):
            send_order_email(order_id=order.id, template="order_received")

    log = EmailLog.objects.get()
    assert (log.status, log.error) == ("failed", "SMTP down")


@pytest.mark.parametrize(
    "template", ["order_received", "order_rejected", "order_not_responded", "order_cancelled"]
)
def test_every_email_renders(template):
    send_order_email(order_id=make_order().id, template=template)
    assert len(mail.outbox) == 1
