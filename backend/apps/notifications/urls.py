from django.urls import path

from . import views

app_name = "notifications"

urlpatterns = [
    path("devices/", views.PushDeviceView.as_view(), name="devices"),
    path("devices/remove/", views.PushDeviceRemoveView.as_view(), name="devices-remove"),
]
