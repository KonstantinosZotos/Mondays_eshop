"""Translated fields (Greek required, English falls back to Greek)."""

from modeltranslation.translator import TranslationOptions, register

from .models import PointsRule, StampCardProgram


@register(PointsRule)
class PointsRuleTranslationOptions(TranslationOptions):
    fields = ["name"]
    required_languages = ["el"]


@register(StampCardProgram)
class StampCardProgramTranslationOptions(TranslationOptions):
    fields = ["name"]
    required_languages = ["el"]
