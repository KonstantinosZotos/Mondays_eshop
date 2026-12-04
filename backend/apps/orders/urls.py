from django.urls import path

from . import views

app_name = "orders"

urlpatterns = [
    path("", views.OrderCreateView.as_view(), name="create"),
    path("quote/", views.CheckoutQuoteView.as_view(), name="quote"),
    path("mine/", views.MyOrdersView.as_view(), name="mine"),
    path("recent/", views.RecentOrdersView.as_view(), name="recent"),
    path("<uuid:public_id>/", views.OrderDetailView.as_view(), name="detail"),
    path("<uuid:public_id>/cancel/", views.OrderCancelView.as_view(), name="cancel"),
]
