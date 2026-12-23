"""
Checkout and order pages. Placing an order needs no account (guest checkout).
The order page is public but addressed by the order's long random tracking ID,
so nobody can guess other people's orders.
"""

from uuid import UUID

from django.db.models import QuerySet
from django.utils.translation import get_language
from django.utils.translation import gettext as _
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.authentication import SessionTokenAuthentication
from apps.catalog.serializers import to_cart_lines
from apps.stores.selectors import store_get

from . import selectors, workflow
from .models import Channel, Order
from .protection import PlacedOrdersThrottle, turnstile_passed
from .quote import checkout_quote
from .serializers import (
    CheckoutErrorSerializer,
    CheckoutInputSerializer,
    CheckoutQuoteInputSerializer,
    CheckoutQuoteSerializer,
    OrderSerializer,
    OrderSummarySerializer,
    RecentOrdersQuerySerializer,
)
from .services import Checkout, CheckoutError, Customer, DeliveryAddress, order_place


class OrderCreateView(APIView):
    """Place an order. The server prices it again; prices from the app are never used."""

    permission_classes = [AllowAny]

    @extend_schema(
        request=CheckoutInputSerializer,
        responses={
            201: OrderSerializer,
            200: OrderSerializer,  # the same checkout sent again (same idempotency key)
            400: CheckoutErrorSerializer,
            429: OpenApiTypes.OBJECT,  # too many orders from this address in an hour
        },
    )
    def post(self, request: Request) -> Response:
        data = CheckoutInputSerializer(data=request.data, context={"request": request})
        data.is_valid(raise_exception=True)
        values = data.validated_data
        # Bot protection (protection.py), for new checkouts only: the same checkout
        # sent again (a double click, a retry) just gets its order back below.
        throttle = PlacedOrdersThrottle()
        if not Order.objects.filter(idempotency_key=values["idempotency_key"]).exists():
            if values["website"]:  # the honeypot: only bots fill it in
                return _refused("rejected", _("Something went wrong. Please try again."))
            if not throttle.allow_request(request, self):
                self.throttled(request, throttle.wait())  # 429, with when to try again
            # The mobile app has no Turnstile (it doesn't work reliably inside
            # apps); instead it only orders logged in, with a verified email,
            # through its session token. Website logins still need Turnstile.
            from_app = isinstance(request.successful_authenticator, SessionTokenAuthentication)
            if not from_app and not turnstile_passed(
                values["turnstile_token"], throttle.get_ident(request)
            ):
                return _refused(
                    "bot_check_failed", _("Please confirm that you're not a robot and try again.")
                )
        user = request.user if request.user.is_authenticated else None
        customer = values["customer"]
        address = values.get("delivery_address")

        try:
            order, created = order_place(
                checkout=Checkout(
                    idempotency_key=values["idempotency_key"],
                    store=store_get(slug=values["store"]),
                    fulfilment=values["fulfilment"],
                    payment_method=values["payment_method"],
                    customer=Customer(
                        name=customer["name"],
                        email=customer.get("email", ""),
                        phone=str(customer["phone"]),
                    ),
                    delivery=DeliveryAddress(**address) if address else None,
                    lines=to_cart_lines(values["lines"]),
                    notes=values["notes"],
                    save_address=values["save_address"],
                    coupon_code=values["coupon_code"],
                    use_points=values["use_points"],
                    save_stamp_cards=tuple(values["save_stamp_cards"]),
                    language=get_language() or "el",  # emails in the customer's language
                    user=user,
                    channel=Channel.APP
                    if isinstance(request.successful_authenticator, SessionTokenAuthentication)
                    else Channel.WEBSITE,
                )
            )
        except CheckoutError as error:
            return Response(
                {
                    "code": error.code,
                    "detail": error.message,
                    "problems": error.problems,
                    "lines": error.line_errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if created:
            throttle.record()  # only placed orders count towards the hourly limit
        order = selectors.order_get(public_id=order.public_id)
        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


def _refused(code: str, detail: str) -> Response:
    """A checkout refused before it was looked at (the same shape as CheckoutError)."""
    return Response(
        {"code": code, "detail": detail, "problems": [], "lines": []},
        status=status.HTTP_400_BAD_REQUEST,
    )


class CheckoutQuoteView(APIView):
    """
    The checkout page's summary: the cart priced by the server, with the
    coupon's discount (or why it can't be used, in the customer's language).
    """

    permission_classes = [AllowAny]

    @extend_schema(request=CheckoutQuoteInputSerializer, responses=CheckoutQuoteSerializer)
    def post(self, request: Request) -> Response:
        data = CheckoutQuoteInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        quote = checkout_quote(
            store=store_get(slug=values["store"]),
            fulfilment=values["fulfilment"],
            lines=to_cart_lines(values["lines"]),
            coupon_code=values["coupon_code"],
            use_points=values["use_points"],
            save_stamp_cards=values["save_stamp_cards"],
            user=request.user if request.user.is_authenticated else None,
            email=values["email"],
        )
        return Response(CheckoutQuoteSerializer(quote).data)


class OrderDetailView(APIView):
    """An order by its tracking ID (confirmation and tracking page)."""

    permission_classes = [AllowAny]

    @extend_schema(responses=OrderSerializer)
    def get(self, request: Request, public_id: UUID) -> Response:
        return Response(OrderSerializer(selectors.order_get(public_id=public_id)).data)


class OrderCancelView(APIView):
    """The customer cancels their order; only possible while it is pending."""

    permission_classes = [AllowAny]
    # Anyone with the (unguessable) tracking link may cancel, like guests do;
    # no login cookie is involved, so no CSRF token either.
    authentication_classes = []

    @extend_schema(request=None, responses={200: OrderSerializer, 400: CheckoutErrorSerializer})
    def post(self, request: Request, public_id: UUID) -> Response:
        order = selectors.order_get(public_id=public_id)
        try:
            workflow.order_cancel_by_customer(order=order)
        except workflow.OrderStatusError as error:
            return Response(
                {"code": "cannot_cancel", "detail": str(error), "problems": [], "lines": []},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(OrderSerializer(selectors.order_get(public_id=public_id)).data)


class MyOrdersPagination(PageNumberPagination):
    page_size = 10


class MyOrdersView(ListAPIView):
    """The logged-in customer's orders, newest first, 10 per page ("My orders")."""

    permission_classes = [IsAuthenticated]
    serializer_class = OrderSummarySerializer
    pagination_class = MyOrdersPagination

    def get_queryset(self) -> QuerySet[Order]:
        return selectors.orders_of_customer(user=self.request.user)


class RecentOrdersView(APIView):
    """
    Orders of the last 24 hours for the app's "your order" bubble: the ones
    whose tracking IDs the device sends (guests), plus the logged-in
    customer's own. Finished ones are included, so the app can show the end.
    """

    permission_classes = [AllowAny]

    @extend_schema(
        parameters=[OpenApiParameter("ids", OpenApiTypes.UUID, many=True)],
        responses=OrderSummarySerializer(many=True),
    )
    def get(self, request: Request) -> Response:
        query = RecentOrdersQuerySerializer(data={"ids": request.query_params.getlist("ids")})
        query.is_valid(raise_exception=True)
        orders = selectors.orders_recent(
            public_ids=query.validated_data.get("ids", []), user=request.user
        )[:5]
        return Response(OrderSummarySerializer(orders, many=True).data)
