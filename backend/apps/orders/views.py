"""
Checkout and order pages. Placing an order needs no account (guest checkout).
The order page is public but addressed by the order's long random tracking ID,
so nobody can guess other people's orders.
"""

from uuid import UUID

from django.utils.translation import get_language
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.serializers import to_cart_lines
from apps.stores.selectors import store_get

from . import selectors, workflow
from .serializers import CheckoutErrorSerializer, CheckoutInputSerializer, OrderSerializer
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
        },
    )
    def post(self, request: Request) -> Response:
        data = CheckoutInputSerializer(data=request.data, context={"request": request})
        data.is_valid(raise_exception=True)
        values = data.validated_data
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
                    language=get_language() or "el",  # emails in the customer's language
                    user=user,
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

        order = selectors.order_get(public_id=order.public_id)
        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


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
