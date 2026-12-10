"""Background tasks: emails are sent by the worker, so checkout never waits for the mail server."""

from django.tasks import task

from . import services


@task
def send_order_email(order_id: int, template: str) -> None:
    services.send_order_email(order_id=order_id, template=template)


@task
def send_order_push(order_id: int, event: str) -> None:
    from .push import push_order_update  # push.py imports the models

    push_order_update(order_id=order_id, event=event)
