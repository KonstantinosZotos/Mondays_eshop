"""
Create the points program, switched off, with the suggested scheme:
1 point per €1, 1 point = €0.05 (5% back), at least 100 points to use them,
up to 50% of an order, a 50-point welcome bonus, expiry after 12 months
without orders. HQ reviews the numbers in admin and switches it on.
"""

from django.db import migrations


def create_program(apps, schema_editor):
    PointsProgram = apps.get_model("loyalty", "PointsProgram")
    if not PointsProgram.objects.exists():
        PointsProgram.objects.create(name="Monday's Points", is_active=False)


class Migration(migrations.Migration):
    dependencies = [("loyalty", "0001_initial")]

    operations = [migrations.RunPython(create_program, migrations.RunPython.noop)]
