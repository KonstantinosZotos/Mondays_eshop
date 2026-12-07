"""Background tasks: orders are sent by the worker, so accepting never waits for xqpos."""

from django.tasks import task

from . import services


@task
def send_to_xqpos(order_id: int) -> None:
    services.pos_order_send(order_id=order_id)
