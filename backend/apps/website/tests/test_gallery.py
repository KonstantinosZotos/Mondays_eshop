"""The marketing site's gallery: web-sized photos, the public list, the import command."""

import json
from io import BytesIO, StringIO

import pytest
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.urls import reverse
from PIL import Image

from apps.website.models import GalleryPhoto

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path / "media"


def photo_bytes(width: int, height: int, fmt: str = "JPEG") -> bytes:
    buffer = BytesIO()
    Image.new("RGB", (width, height), "green").save(buffer, fmt)
    return buffer.getvalue()


def make_photo(**fields) -> GalleryPhoto:
    upload = SimpleUploadedFile("Barista Μονday.png", photo_bytes(3000, 4000, "PNG"))
    return GalleryPhoto.objects.create(image=upload, **fields)


def test_a_large_photo_is_made_web_sized_with_a_thumbnail():
    photo = make_photo(alt_el="Barista")

    assert (photo.width, photo.height) == (1500, 2000)  # longest side 2000, same shape
    assert photo.image.name.startswith("website/gallery/") and photo.image.name.endswith(".jpg")
    with Image.open(photo.thumbnail.path) as thumbnail:
        assert thumbnail.width == 700
    # saving again (e.g. a new description) doesn't make new copies
    thumbnail_name = photo.thumbnail.name
    photo.alt_el = "Barista στο Monday's"
    photo.save()
    assert photo.thumbnail.name == thumbnail_name


def test_the_site_gets_shown_photos_in_order_in_its_language(api_client):
    second = make_photo(alt_el="Δεύτερη", alt_en="Second", sort_order=2)
    first = make_photo(alt_el="Πρώτη", alt_en="First", sort_order=1)
    make_photo(alt_el="Κρυφή", sort_order=3, is_active=False)

    body = api_client.get(reverse("website:gallery"), HTTP_ACCEPT_LANGUAGE="en").json()

    assert [p["id"] for p in body] == [first.pk, second.pk]
    assert body[0]["alt"] == "First"
    assert body[0]["image"].startswith("http://testserver/media/website/gallery/")
    assert (body[0]["width"], body[0]["height"]) == (1500, 2000)


def test_import_adds_a_folder_once_with_descriptions(tmp_path):
    folder = tmp_path / "photos"
    folder.mkdir()
    (folder / "IMG_2.jpg").write_bytes(photo_bytes(800, 1000))
    (folder / "IMG_1.jpg").write_bytes(photo_bytes(800, 1000))
    (folder / "notes.txt").write_text("not a photo")
    descriptions = tmp_path / "descriptions.json"
    descriptions.write_text(json.dumps({"IMG_1.jpg": {"el": "Φρέσκος χυμός", "en": "Fresh juice"}}))

    call_command("import_gallery", str(folder), descriptions=str(descriptions), stdout=StringIO())
    call_command("import_gallery", str(folder), stdout=StringIO())  # again: nothing new

    photos = list(GalleryPhoto.objects.all())
    assert len(photos) == 2
    assert [p.image.name.split("/")[-1] for p in photos] == ["img_1.jpg", "img_2.jpg"]
    assert (photos[0].alt_el, photos[0].alt_en) == ("Φρέσκος χυμός", "Fresh juice")


MP4 = b"\x00\x00\x00\x20ftypisom" + bytes(500)  # how every MP4 file begins


def test_an_item_can_have_a_video_that_the_site_receives(api_client):
    photo = make_photo(alt_el="Βίντεο από το festival")
    photo.video = SimpleUploadedFile("festival.mp4", MP4, content_type="video/mp4")
    photo.full_clean()
    photo.save()

    body = api_client.get(reverse("website:gallery")).json()

    assert body[0]["video"].startswith("http://testserver/media/website/gallery/videos/festival")
    assert body[0]["image"]  # the photo is the video's cover


@pytest.mark.parametrize(
    ("name", "content"),
    [("festival.mov", MP4), ("festival.mp4", b"not a video at all, only renamed")],
)
def test_only_real_mp4_videos_are_accepted(name, content):
    photo = make_photo()
    photo.video = SimpleUploadedFile(name, content)

    with pytest.raises(ValidationError) as error:
        photo.full_clean()

    assert "video" in error.value.message_dict
