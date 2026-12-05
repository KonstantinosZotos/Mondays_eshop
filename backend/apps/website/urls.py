from django.urls import path

from . import views

app_name = "website"

urlpatterns = [
    path("gallery/", views.GalleryView.as_view(), name="gallery"),
    path("featured/", views.FeaturedView.as_view(), name="featured"),
    path("inquiries/", views.InquiryView.as_view(), name="inquiries"),
]
