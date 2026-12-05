"""
Adds a folder of photos to the site's gallery (made web-sized on save):

    python manage.py import_gallery /path/to/photos
    python manage.py import_gallery /path/to/photos --descriptions descriptions.json

descriptions.json gives each file's description in Greek and English:
    {"IMG_6460.jpg": {"el": "Barista στο Monday's", "en": "Barista at Monday's"}}

Photos are added in file-name order, after the ones already there. A file
already imported (same name) is skipped, so it is safe to run again.
"""

import json
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Max
from django.utils.text import slugify

from apps.core.validators import IMAGE_EXTENSIONS
from apps.website.models import GalleryPhoto


class Command(BaseCommand):
    help = "Add a folder of photos to the website's gallery."

    def add_arguments(self, parser) -> None:
        parser.add_argument("folder", help="A folder of .jpg, .jpeg, .png or .webp photos.")
        parser.add_argument("--descriptions", help="JSON file: file name -> {el, en}.")

    def handle(self, *args, **options) -> None:
        folder = Path(options["folder"])
        if not folder.is_dir():
            raise CommandError(f"Not a folder: {folder}")
        descriptions = {}
        if options["descriptions"]:
            descriptions = json.loads(Path(options["descriptions"]).read_text(encoding="utf-8"))

        files = sorted(
            p for p in folder.iterdir() if p.suffix.lower().lstrip(".") in IMAGE_EXTENSIONS
        )
        position = GalleryPhoto.objects.aggregate(last=Max("sort_order"))["last"] or 0
        added = skipped = 0
        for path in files:
            stem = slugify(path.stem) or "photo"
            if GalleryPhoto.objects.filter(image__startswith=f"website/gallery/{stem}").exists():
                skipped += 1
                continue
            position += 1
            text = descriptions.get(path.name, {})
            photo = GalleryPhoto(
                alt_el=text.get("el", ""), alt_en=text.get("en", ""), sort_order=position
            )
            with path.open("rb") as handle:
                photo.image = File(handle, name=path.name)
                photo.save()  # makes the web-sized copy and the thumbnail
            added += 1
            self.stdout.write(f"  {path.name} -> {photo.width}x{photo.height}")
        self.stdout.write(self.style.SUCCESS(f"Gallery: {added} added, {skipped} already there."))
