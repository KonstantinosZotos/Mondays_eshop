"""Translated fields (English falls back to Greek)."""

from modeltranslation.translator import TranslationOptions, register

from .models import GalleryPhoto


@register(GalleryPhoto)
class GalleryPhotoTranslationOptions(TranslationOptions):
    fields = ["alt"]
