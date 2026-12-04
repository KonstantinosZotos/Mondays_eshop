"""
Write the OpenAPI description of the login/signup API (django-allauth) to a
file, so the frontend can generate TypeScript types from it, exactly like our
own API schema (see `pnpm api:sync`).
"""

import json

from allauth.headless.spec.internal.schema import get_schema
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Export the allauth (login/signup) OpenAPI schema as JSON."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--file", help="Write to this file instead of the console.")

    def handle(self, *args, **options) -> None:
        schema = json.dumps(get_schema(), indent=2, sort_keys=True, ensure_ascii=False) + "\n"
        if options["file"]:
            with open(options["file"], "w", encoding="utf-8") as file:
                file.write(schema)
        else:
            self.stdout.write(schema, ending="")
