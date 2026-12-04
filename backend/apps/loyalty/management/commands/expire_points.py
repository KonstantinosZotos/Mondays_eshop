from django.core.management.base import BaseCommand

from apps.loyalty.services import points_expire_inactive


class Command(BaseCommand):
    help = (
        "Expire the points of customers with no completed order for the active program's "
        "'expire after months without orders'. Run once a day."
    )

    def handle(self, *args, **options) -> None:
        count = points_expire_inactive()
        self.stdout.write(f"{count} balance(s) expired.")
