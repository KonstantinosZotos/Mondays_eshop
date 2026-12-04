from django.core.management.base import BaseCommand

from apps.orders.workflow import orders_expire_overdue


class Command(BaseCommand):
    help = (
        "Mark pending orders past their accept-by time as 'store did not respond'. "
        "A safety net for the per-order background task; safe to run on a schedule."
    )

    def handle(self, *args, **options) -> None:
        count = orders_expire_overdue()
        self.stdout.write(f"{count} overdue order(s) marked as not responded.")
