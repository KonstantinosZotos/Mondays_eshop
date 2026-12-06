"""
The database table of the cache (settings.CACHES), where the rate limits keep
their counters. A migration, so every database gets it with "migrate".
"""

from django.core.management import call_command
from django.db import migrations


def create_cache_table(apps, schema_editor):
    # Does nothing for caches that aren't in the database (tests use memory).
    call_command("createcachetable", database=schema_editor.connection.alias)


class Migration(migrations.Migration):
    dependencies = []

    operations = [migrations.RunPython(create_cache_table, migrations.RunPython.noop)]
