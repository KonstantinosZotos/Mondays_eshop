"""The site's contact and franchise forms, and the favourites chosen in admin."""

import pytest
from django.core import mail
from django.core.cache import cache
from django.tasks import default_task_backend
from django.urls import reverse

from apps.catalog.tests.factories import make_product
from apps.website.models import FeaturedProduct, Inquiry
from apps.website.services import send_inquiry_email

pytestmark = pytest.mark.django_db

URL = reverse("website:inquiries")
CONTACT = {"kind": "contact", "name": "Μαρία  Π.", "email": "maria@example.com", "message": "Γεια!"}
FRANCHISE = {
    "kind": "franchise",
    "name": "Νίκος",
    "email": "nikos@example.com",
    "phone": "6900000000",
    "area": "Πειραιάς",
}


@pytest.fixture(autouse=True)
def _fresh():
    cache.clear()  # the hourly limit is counted in the cache
    default_task_backend.clear()


def send(api_client, data, **headers):
    return api_client.post(URL, data, format="json", **headers)


def test_a_contact_message_is_saved_and_emailed_to_hq(
    api_client, settings, django_capture_on_commit_callbacks
):
    settings.CONTACT_EMAILS = ["info@mondayscafe.gr"]
    with django_capture_on_commit_callbacks(execute=True):
        response = send(api_client, CONTACT, HTTP_ACCEPT_LANGUAGE="en")

    assert response.status_code == 201
    inquiry = Inquiry.objects.get()
    assert (inquiry.name, inquiry.language, inquiry.is_handled) == ("Μαρία Π.", "en", False)
    [queued] = default_task_backend.results
    assert queued.args == [inquiry.id]

    send_inquiry_email(inquiry_id=inquiry.id)  # what the worker does
    [email] = mail.outbox
    assert email.to == ["info@mondayscafe.gr"]
    assert email.reply_to == ["maria@example.com"]  # "Reply" answers the visitor
    assert "Μαρία Π." in email.subject
    assert "Γεια!" in email.body


def test_franchise_messages_go_to_the_franchise_address(api_client, settings):
    settings.FRANCHISE_EMAILS = ["franchise@mondayscafe.gr"]
    assert send(api_client, FRANCHISE).status_code == 201

    send_inquiry_email(inquiry_id=Inquiry.objects.get().id)

    assert mail.outbox[0].to == ["franchise@mondayscafe.gr"]
    assert "Πειραιάς" in mail.outbox[0].body


@pytest.mark.parametrize(
    ("data", "missing"),
    [
        ({**CONTACT, "message": ""}, "message"),
        ({**FRANCHISE, "phone": ""}, "phone"),
        ({**FRANCHISE, "area": ""}, "area"),
        ({**CONTACT, "email": "not-an-email"}, "email"),
    ],
)
def test_each_form_asks_for_what_hq_needs(api_client, data, missing):
    response = send(api_client, data)

    assert response.status_code == 400
    assert missing in response.json()
    assert not Inquiry.objects.exists()


def test_robots_that_fill_the_hidden_field_are_ignored_quietly(api_client):
    response = send(api_client, {**CONTACT, "website": "https://spam.example"})

    assert response.status_code == 201  # the robot sees success...
    assert not Inquiry.objects.exists()  # ...but nothing is saved or sent
    assert not default_task_backend.results


def test_one_address_can_send_only_a_few_messages_an_hour(api_client):
    statuses = [send(api_client, CONTACT).status_code for _ in range(11)]

    assert statuses == [201] * 10 + [429]


def test_the_site_gets_the_chosen_favourites_in_order(api_client):
    juice, coffee, hidden = make_product(name="Juice"), make_product(name="Coffee"), make_product()
    FeaturedProduct.objects.create(product=juice, sort_order=2)
    FeaturedProduct.objects.create(product=coffee, sort_order=1)
    hidden.is_active = False
    hidden.save()
    FeaturedProduct.objects.create(product=hidden, sort_order=3)

    body = api_client.get(reverse("website:featured")).json()

    assert body == {"products": [coffee.id, juice.id]}
