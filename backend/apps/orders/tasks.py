"""Background tasks of the orders module (run by the worker: manage.py db_worker)."""

from django.tasks import task

from . import workflow


@task
def expire_order_if_pending(order_id: int) -> None:
    """Scheduled for each new order at its accept_by time (see services.order_place)."""
    workflow.order_expire_if_pending(order_id=order_id)
