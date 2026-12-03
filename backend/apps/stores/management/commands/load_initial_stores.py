from django.contrib.gis.geos import Point
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.stores import services
from apps.stores.initial_stores import INITIAL_STORES, PLACEHOLDER_HOURS, ZONE_RADIUS_M
from apps.stores.models import OpeningHours, Store


class Command(BaseCommand):
    help = (
        "Create the initial Mondays stores with placeholder hours and a 4 km delivery zone. "
        "Safe to run again: stores that already exist are left untouched."
    )

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        for data in INITIAL_STORES:
            if Store.objects.filter(slug=data["slug"]).exists():
                self.stdout.write(f"Skipped {data['slug']} (already exists)")
                continue

            store = Store.objects.create(
                slug=data["slug"],
                name_el=data["name_el"],
                name_en=data["name_en"],
                address=data["address"],
                phone=data["phone"],
                location=Point(data["longitude"], data["latitude"], srid=4326),
            )
            OpeningHours.objects.bulk_create(
                OpeningHours(store=store, weekday=day, opens_at=opens, closes_at=closes)
                for day, opens, closes in PLACEHOLDER_HOURS
            )
            services.delivery_zone_create_radius(
                store=store, radius_m=ZONE_RADIUS_M, name=f"{ZONE_RADIUS_M // 1000} km"
            )
            self.stdout.write(self.style.SUCCESS(f"Created {data['slug']}"))
