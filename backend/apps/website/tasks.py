"""Background tasks: the worker emails HQ, so the visitor never waits for the mail server."""

from django.tasks import task

from . import services


@task
def send_inquiry_email(inquiry_id: int) -> None:
    services.send_inquiry_email(inquiry_id=inquiry_id)
