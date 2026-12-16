"""
Switch on PostgreSQL's built-in `unaccent`, so admin search ignores accents:
«μπαρα», «ΜΠΑΡΑ» and «Μπάρα» all find the same products and customers.
"""

from django.contrib.postgres.operations import UnaccentExtension
from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("core", "0001_cache_table")]

    operations = [UnaccentExtension()]
