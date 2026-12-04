"""Translated fields (Greek required, English falls back to Greek)."""

from modeltranslation.translator import TranslationOptions, register

from .models import Category, Modifier, ModifierGroup, Product


@register(Category)
class CategoryTranslationOptions(TranslationOptions):
    fields = ["name"]
    required_languages = ["el"]


@register(Product)
class ProductTranslationOptions(TranslationOptions):
    fields = ["name", "description"]
    required_languages = {"el": ["name"]}  # the description is optional


@register(ModifierGroup)
class ModifierGroupTranslationOptions(TranslationOptions):
    fields = ["name"]
    required_languages = ["el"]


@register(Modifier)
class ModifierTranslationOptions(TranslationOptions):
    fields = ["name"]
    required_languages = ["el"]
