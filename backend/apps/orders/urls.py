from django.urls import path

from . import views

app_name = "orders"

urlpatterns = [
    path("", views.OrderCreateView.as_view(), name="create"),
    path("<uuid:public_id>/", views.OrderDetailView.as_view(), name="detail"),
    path("<uuid:public_id>/cancel/", views.OrderCancelView.as_view(), name="cancel"),
]
