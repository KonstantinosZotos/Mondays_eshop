from rest_framework import serializers

from .models import PushDevice

# Expo's push tokens look like "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]".
EXPO_TOKEN = r"^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$"


class PushDeviceInputSerializer(serializers.Serializer):
    token = serializers.RegexField(EXPO_TOKEN, max_length=200, help_text="Expo's push token.")
    platform = serializers.ChoiceField(choices=PushDevice.Platform.choices)


class PushDeviceRemoveSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)
