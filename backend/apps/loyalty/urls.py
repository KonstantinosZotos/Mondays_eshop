from django.urls import path

from . import views

app_name = "loyalty"

urlpatterns = [
    path("me/", views.MyPointsView.as_view(), name="me"),
]
