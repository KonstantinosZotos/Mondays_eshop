from django.core.management.base import BaseCommand

from apps.loyalty.services import points_expire_inactive
from apps.loyalty.stamp_services import stamps_expire_inactive


class Command(BaseCommand):
    help = (
        "Expire points and stamps of customers inactive for longer than their program "
        "allows (months without a completed order / without a stamp). Run once a day."
    )

    def handle(self, *args, **options) -> None:
        points = points_expire_inactive()
        stamps = stamps_expire_inactive()
        self.stdout.write(f"{points} points balance(s) and {stamps} stamp card(s) expired.")
