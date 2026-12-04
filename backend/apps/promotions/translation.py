"""Translated fields (Greek required, English falls back to Greek)."""

from modeltranslation.translator import TranslationOptions, register

from .models import Coupon


@register(Coupon)
class CouponTranslationOptions(TranslationOptions):
    fields = ["title"]
    required_languages = ["el"]
