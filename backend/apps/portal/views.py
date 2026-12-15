"""
Store portal API. Every view requires login (the default) and checks that the
user works in the store (or is HQ) through access.py.
"""

from django.core.exceptions import ValidationError
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog import services as catalog_services
from apps.catalog.models import Modifier, Product
from apps.catalog.selectors import store_stock
from apps.orders import workflow
from apps.stores import services as store_services
from apps.xqpos import services as xqpos_services

from . import access, selectors
from .serializers import (
    ACTIONS,
    AutoAcceptInputSerializer,
    AvailabilityInputSerializer,
    BoardSerializer,
    FulfilmentInputSerializer,
    OrderActionInputSerializer,
    PauseInputSerializer,
    PortalOrderSerializer,
    PortalStoreSerializer,
    StockSerializer,
)


def _error(message: str) -> Response:
    return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)


class MyStoresView(APIView):
    """The stores the logged-in user works in (all stores for HQ)."""

    @extend_schema(responses=PortalStoreSerializer(many=True))
    def get(self, request: Request) -> Response:
        stores = access.managed_stores(request.user)
        return Response(PortalStoreSerializer(stores, many=True).data)


class BoardView(APIView):
    """The orders board of a store. The portal asks for it every 5 seconds."""

    @extend_schema(responses=BoardSerializer)
    def get(self, request: Request, slug: str) -> Response:
        store = access.store_for(request.user, slug)
        # Safety net: staff must never see (or accept) an order whose 10 minutes
        # have passed, even if its background task was lost.
        workflow.orders_close_overdue(store=store)
        board = {
            "server_time": timezone.now(),
            "store": store,
            "orders": selectors.board_orders(store=store),
        }
        return Response(BoardSerializer(board).data)


class OrderActionView(APIView):
    """
    Staff answer an order: accept (minutes), reject (reason), ready,
    out_for_delivery, complete, estimate (minutes), cancel (reason); and
    pos_retry: send it to xqpos again after it failed.
    """

    @extend_schema(request=OrderActionInputSerializer, responses=PortalOrderSerializer)
    def post(self, request: Request, public_id, action: str) -> Response:
        if action not in ACTIONS:
            return Response(status=status.HTTP_404_NOT_FOUND)
        order = access.order_for(request.user, public_id)
        data = OrderActionInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        minutes, reason, user = (
            data.validated_data.get("minutes"),
            data.validated_data["reason"],
            request.user,
        )

        if action in {"accept", "estimate"} and minutes is None:
            return _error("minutes is required.")
        try:
            match action:
                case "accept":
                    order = workflow.order_accept(order=order, actor=user, minutes=minutes)
                case "estimate":
                    order = workflow.order_change_estimate(order=order, actor=user, minutes=minutes)
                case "reject":
                    order = workflow.order_reject(order=order, actor=user, reason=reason)
                case "cancel":
                    order = workflow.order_cancel_by_store(order=order, actor=user, reason=reason)
                case "ready":
                    order = workflow.order_mark_ready(order=order, actor=user)
                case "out_for_delivery":
                    order = workflow.order_mark_out_for_delivery(order=order, actor=user)
                case "complete":
                    order = workflow.order_complete(order=order, actor=user)
                case "pos_retry":
                    xqpos_services.pos_order_retry(order=order)
        except (workflow.OrderStatusError, xqpos_services.PosRetryError) as error:
            return _error(str(error))
        order = selectors.board_orders(store=order.store).get(pk=order.pk)
        return Response(PortalOrderSerializer(order).data)


class PauseView(APIView):
    """Pause online orders for some minutes, or until closing (minutes = null)."""

    @extend_schema(request=PauseInputSerializer, responses=PortalStoreSerializer)
    def post(self, request: Request, slug: str) -> Response:
        store = access.store_for(request.user, slug)
        data = PauseInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            store = store_services.store_pause(store=store, minutes=data.validated_data["minutes"])
        except ValidationError as error:
            return _error(error.messages[0])
        return Response(PortalStoreSerializer(store).data)


class ResumeView(APIView):
    """Take online orders again."""

    @extend_schema(request=None, responses=PortalStoreSerializer)
    def post(self, request: Request, slug: str) -> Response:
        store = store_services.store_resume(store=access.store_for(request.user, slug))
        return Response(PortalStoreSerializer(store).data)


class FulfilmentView(APIView):
    """
    Open or close pickup or delivery, e.g. {"delivery": false} when there's no
    courier. It stays that way until changed again.
    """

    @extend_schema(request=FulfilmentInputSerializer, responses=PortalStoreSerializer)
    def post(self, request: Request, slug: str) -> Response:
        store = access.store_for(request.user, slug)
        data = FulfilmentInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        store = store_services.store_set_fulfilment(store=store, **data.validated_data)
        return Response(PortalStoreSerializer(store).data)


class AutoAcceptView(APIView):
    """Accept new orders automatically with the default time, or stop: {"enabled": true}."""

    @extend_schema(request=AutoAcceptInputSerializer, responses=PortalStoreSerializer)
    def post(self, request: Request, slug: str) -> Response:
        store = access.store_for(request.user, slug)
        data = AutoAcceptInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        store = store_services.store_set_auto_accept(
            store=store, enabled=data.validated_data["enabled"]
        )
        return Response(PortalStoreSerializer(store).data)


class StockView(APIView):
    """Products and options of the store, with what's out of stock."""

    @extend_schema(responses=StockSerializer)
    def get(self, request: Request, slug: str) -> Response:
        store = access.store_for(request.user, slug)
        return Response(StockSerializer(store_stock(store=store)).data)


class ProductAvailabilityView(APIView):
    """Mark a product out of stock (until closing or until reactivated) or back in stock."""

    @extend_schema(request=AvailabilityInputSerializer, responses={204: None})
    def post(self, request: Request, slug: str, product_id: int) -> Response:
        store = access.store_for(request.user, slug)
        product = get_object_or_404(Product, pk=product_id)
        data = AvailabilityInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        if data.validated_data["available"]:
            catalog_services.product_mark_available(store=store, product=product)
        else:
            catalog_services.product_mark_unavailable(
                store=store,
                product=product,
                indefinitely=data.validated_data["until"] == "reactivated",
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ModifierAvailabilityView(APIView):
    """Mark an option out of stock (until closing or until reactivated) or back in stock."""

    @extend_schema(request=AvailabilityInputSerializer, responses={204: None})
    def post(self, request: Request, slug: str, modifier_id: int) -> Response:
        store = access.store_for(request.user, slug)
        modifier = get_object_or_404(Modifier, pk=modifier_id)
        data = AvailabilityInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        if data.validated_data["available"]:
            catalog_services.modifier_mark_available(store=store, modifier=modifier)
        else:
            catalog_services.modifier_mark_unavailable(
                store=store,
                modifier=modifier,
                indefinitely=data.validated_data["until"] == "reactivated",
            )
        return Response(status=status.HTTP_204_NO_CONTENT)
