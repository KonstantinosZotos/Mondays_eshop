from django.urls import path

from . import views

app_name = "portal"

urlpatterns = [
    path("stores/", views.MyStoresView.as_view(), name="stores"),
    path("stores/<slug:slug>/board/", views.BoardView.as_view(), name="board"),
    path("stores/<slug:slug>/pause/", views.PauseView.as_view(), name="pause"),
    path("stores/<slug:slug>/resume/", views.ResumeView.as_view(), name="resume"),
    path("stores/<slug:slug>/fulfilment/", views.FulfilmentView.as_view(), name="fulfilment"),
    path("stores/<slug:slug>/auto-accept/", views.AutoAcceptView.as_view(), name="auto-accept"),
    path("stores/<slug:slug>/stock/", views.StockView.as_view(), name="stock"),
    path(
        "stores/<slug:slug>/stock/products/<int:product_id>/",
        views.ProductAvailabilityView.as_view(),
        name="product-availability",
    ),
    path(
        "stores/<slug:slug>/stock/modifiers/<int:modifier_id>/",
        views.ModifierAvailabilityView.as_view(),
        name="modifier-availability",
    ),
    path(
        "orders/<uuid:public_id>/actions/<str:action>/",
        views.OrderActionView.as_view(),
        name="order-action",
    ),
]
