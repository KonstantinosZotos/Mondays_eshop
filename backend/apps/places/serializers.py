from rest_framework import serializers

# The app's search session: a random id it makes per search (letters, digits, "-").
SESSION = {"max_length": 64, "regex": r"^[A-Za-z0-9_-]+$"}


class SuggestionsQuerySerializer(serializers.Serializer):
    q = serializers.CharField(max_length=200, help_text="What the customer typed.")
    session = serializers.RegexField(help_text="The search session (one per search).", **SESSION)


class DetailQuerySerializer(serializers.Serializer):
    session = serializers.RegexField(help_text="The same session as the suggestions.", **SESSION)


class SuggestionSerializer(serializers.Serializer):
    id = serializers.CharField(help_text="Google's place id; ask /places/<id>/ when picked.")
    main_text = serializers.CharField(help_text='e.g. "Ermou 10"')
    secondary_text = serializers.CharField(help_text='e.g. "Athina, Greece"')


class PlaceSerializer(serializers.Serializer):
    label = serializers.CharField()
    latitude = serializers.FloatField()
    longitude = serializers.FloatField()
    street = serializers.CharField(allow_blank=True)
    street_number = serializers.CharField(allow_blank=True, help_text="Empty if Google has none.")
    city = serializers.CharField(allow_blank=True)
    postal_code = serializers.CharField(allow_blank=True)
