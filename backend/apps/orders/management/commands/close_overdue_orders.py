from django.core.management.base import BaseCommand

from apps.orders.workflow import orders_close_overdue


class Command(BaseCommand):
    help = (
        "Close orders past their deadlines: pending orders past their accept-by time "
        "become 'store did not respond', and orders in progress an hour past their "
        "promised time become 'completed'. A safety net for the per-order background "
        "tasks; safe to run on a schedule."
    )

    def handle(self, *args, **options) -> None:
        count = orders_close_overdue()
        self.stdout.write(f"{count} overdue order(s) closed.")
