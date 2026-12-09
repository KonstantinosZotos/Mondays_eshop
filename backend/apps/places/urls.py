from django.urls import path

from . import views

app_name = "places"

urlpatterns = [
    path("suggestions/", views.PlaceSuggestionsView.as_view(), name="suggestions"),
    path("<str:place_id>/", views.PlaceDetailView.as_view(), name="detail"),
]
