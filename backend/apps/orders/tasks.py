"""Background tasks of the orders module (run by the worker: manage.py db_worker)."""

from django.tasks import task

from . import workflow


@task
def expire_order_if_pending(order_id: int) -> None:
    """Scheduled for each new order at its accept_by time (see services.order_place)."""
    workflow.order_expire_if_pending(order_id=order_id)


@task
def accept_order_automatically(order_id: int) -> None:
    """Queued for each new order of a store that accepts orders automatically."""
    workflow.order_accept_automatically(order_id=order_id)


@task
def complete_order_if_overdue(order_id: int) -> None:
    """Scheduled an hour after the promised time, at accept and at each estimate change."""
    workflow.order_complete_if_overdue(order_id=order_id)
