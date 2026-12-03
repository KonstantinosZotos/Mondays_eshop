"""
Which model fields are translated (django-modeltranslation).

Registering Store.name creates the columns name_el and name_en. Reading
store.name returns the value in the language of the current request
(falling back to Greek when the English one is empty).
"""

from modeltranslation.translator import TranslationOptions, register

from .models import Store


@register(Store)
class StoreTranslationOptions(TranslationOptions):
    fields = ["name"]
    required_languages = ["el"]
