"""
Read-only queries of the accounts module.

Every address query starts from the user, so one customer can never see
another customer's addresses: someone else's address simply isn't found (404).
"""

from django.db.models import QuerySet
from django.shortcuts import get_object_or_404

from .models import Address, User


def address_list(*, user: User) -> QuerySet[Address]:
    return Address.objects.filter(user=user)


def address_get(*, user: User, address_id: int) -> Address:
    return get_object_or_404(address_list(user=user), pk=address_id)
