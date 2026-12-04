from django.urls import path

from . import views

app_name = "catalog"

urlpatterns = [
    path("stores/<slug:slug>/menu/", views.StoreMenuView.as_view(), name="store-menu"),
]
