from django.urls import path

from . import views

app_name = "accounts"

urlpatterns = [
    path("me/", views.MeView.as_view(), name="me"),
    path("me/delete/", views.DeleteAccountView.as_view(), name="me-delete"),
    path("addresses/", views.AddressListCreateView.as_view(), name="address-list"),
    path("addresses/<int:address_id>/", views.AddressDetailView.as_view(), name="address-detail"),
    path(
        "addresses/<int:address_id>/set-default/",
        views.AddressSetDefaultView.as_view(),
        name="address-set-default",
    ),
]
