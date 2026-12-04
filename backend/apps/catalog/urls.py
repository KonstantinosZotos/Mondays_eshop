from django.urls import path

from . import views

app_name = "catalog"

urlpatterns = [
    path("stores/<slug:slug>/menu/", views.StoreMenuView.as_view(), name="store-menu"),
    path("stores/<slug:slug>/cart/quote/", views.CartQuoteView.as_view(), name="cart-quote"),
]
