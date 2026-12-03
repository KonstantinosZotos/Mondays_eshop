from django.urls import path

from . import views

app_name = "stores"

urlpatterns = [
    path("", views.StoreListView.as_view(), name="list"),
    # Fixed paths come before "<slug>/" so they aren't mistaken for a slug.
    path("nearby/", views.StoreNearbyView.as_view(), name="nearby"),
    path("delivery-check/", views.StoreDeliveryCheckView.as_view(), name="delivery-check"),
    path("<slug:slug>/", views.StoreDetailView.as_view(), name="detail"),
]
