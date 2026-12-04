"""
Order emails: rendered in the customer's language from the shared email
layout, sent, and logged in EmailLog.
"""

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils import timezone, translation

from apps.orders.models import Order
from apps.orders.selectors import order_get_by_id

from .models import EmailLog

# Which email goes out for each order status (no email for ready/out for delivery/completed).
EMAIL_FOR_STATUS = {
    "accepted": "order_accepted",
    "rejected": "order_rejected",
    "not_responded": "order_not_responded",
    "cancelled": "order_cancelled",
}
ORDER_EMAILS = {"order_received", *EMAIL_FOR_STATUS.values()}


def tracking_url(order: Order) -> str:
    return f"{settings.FRONTEND_URL}/order/{order.public_id}"


def send_order_email(*, order_id: int, template: str) -> EmailLog:
    if template not in ORDER_EMAILS:
        raise ValueError(f"Unknown order email: {template}")
    order = order_get_by_id(order_id=order_id)
    log = EmailLog.objects.create(
        order=order, recipient=order.customer_email, template=template, language=order.language
    )
    context = {"order": order, "items": order.items.all(), "tracking_url": tracking_url(order)}

    with translation.override(order.language):
        subject = " ".join(
            render_to_string(f"emails/orders/{template}_subject.txt", context).split()
        )
        message = EmailMultiAlternatives(
            subject=f"Monday's · {subject}",
            body=render_to_string(f"emails/orders/{template}.txt", context),
            to=[order.customer_email],
        )
        message.attach_alternative(
            render_to_string(f"emails/orders/{template}.html", context), "text/html"
        )

    log.subject = message.subject
    try:
        message.send()
    except Exception as error:
        log.status, log.error = EmailLog.Status.FAILED, str(error)
        log.save(update_fields=["subject", "status", "error", "updated_at"])
        raise  # the task is marked as failed too
    log.status, log.sent_at = EmailLog.Status.SENT, timezone.now()
    log.save(update_fields=["subject", "status", "sent_at", "updated_at"])
    return log
