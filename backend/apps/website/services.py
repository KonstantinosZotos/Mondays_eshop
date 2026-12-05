"""Saving and emailing the messages sent through the site's forms."""

from django.conf import settings
from django.core.mail import EmailMessage
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import translation

from .models import Inquiry


def inquiry_create(*, language: str, **fields) -> Inquiry:
    """Save the message, then (once it is safely saved) ask the worker to email HQ."""
    from .tasks import send_inquiry_email  # tasks imports this module

    inquiry = Inquiry.objects.create(language=language[:5], **fields)
    transaction.on_commit(lambda: send_inquiry_email.enqueue(inquiry.id))
    return inquiry


def send_inquiry_email(*, inquiry_id: int) -> None:
    """
    Email the message to HQ. Replying to the email answers the visitor
    (Reply-To). Nothing is sent to the visitor: a form that emails any address
    typed into it could be used to send spam to strangers.
    """
    inquiry = Inquiry.objects.get(pk=inquiry_id)
    recipients = (
        settings.FRANCHISE_EMAILS
        if inquiry.kind == Inquiry.Kind.FRANCHISE
        else settings.CONTACT_EMAILS
    )
    with translation.override("el"):  # HQ reads Greek
        context = {"inquiry": inquiry, "kind": inquiry.get_kind_display()}
        subject = " ".join(render_to_string("emails/website/inquiry_subject.txt", context).split())
        body = render_to_string("emails/website/inquiry.txt", context)
    EmailMessage(
        subject=f"Monday's · {subject}", body=body, to=recipients, reply_to=[inquiry.email]
    ).send()
