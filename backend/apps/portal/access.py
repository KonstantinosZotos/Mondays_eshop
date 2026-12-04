"""Who may use the portal for which store: its staff, and HQ (is_staff) for every store."""

from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied

from apps.accounts.models import User
from apps.orders.models import Order
from apps.stores.models import Store
from apps.stores.selectors import store_list, user_can_manage_store


def managed_stores(user: User):
    """The active stores the user works in (all of them for HQ), with opening hours."""
    stores = store_list()
    return stores if user.is_staff else stores.filter(memberships__user=user)


def store_for(user: User, slug: str) -> Store:
    store = get_object_or_404(store_list(), slug=slug)
    if not user_can_manage_store(user=user, store=store):
        raise PermissionDenied
    return store


def order_for(user: User, public_id) -> Order:
    order = get_object_or_404(Order.objects.select_related("store"), public_id=public_id)
    if not user_can_manage_store(user=user, store=order.store):
        raise PermissionDenied
    return order
