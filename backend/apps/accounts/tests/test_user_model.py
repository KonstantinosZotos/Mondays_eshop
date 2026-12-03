import pytest
from django.contrib.auth import get_user_model

User = get_user_model()


@pytest.mark.django_db
def test_create_user_uses_email_as_login():
    user = User.objects.create_user(email="Maria@Example.com", password="s3cret-pass")

    assert user.email == "Maria@example.com"  # domain part is lower-cased
    assert user.check_password("s3cret-pass")
    assert not user.is_staff
    assert not user.is_superuser


@pytest.mark.django_db
def test_create_user_requires_email():
    with pytest.raises(ValueError):
        User.objects.create_user(email="", password="s3cret-pass")


@pytest.mark.django_db
def test_create_superuser_sets_admin_flags():
    admin = User.objects.create_superuser(email="admin@example.com", password="s3cret-pass")

    assert admin.is_staff
    assert admin.is_superuser
