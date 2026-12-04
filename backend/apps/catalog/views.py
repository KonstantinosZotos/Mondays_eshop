"""Public menu endpoint: visitors browse the menu before logging in."""

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.stores.selectors import store_get

from . import selectors
from .cart import quote_cart
from .serializers import CartQuoteInputSerializer, CartQuoteSerializer, MenuSerializer


class StoreMenuView(APIView):
    """
    The menu of a store: categories, products with the store's prices, and
    their modifiers. Out-of-stock items are included with is_available=false.
    Names come back in the request's language (Accept-Language: el or en).
    """

    permission_classes = [AllowAny]

    @extend_schema(responses=MenuSerializer)
    def get(self, request: Request, slug: str) -> Response:
        store = store_get(slug=slug, with_hours=False)
        menu = selectors.store_menu(store=store)
        return Response(MenuSerializer(menu, context={"request": request}).data)


class CartQuoteView(APIView):
    """
    The server's price for a cart: each line priced from the store's menu (or
    flagged if it can't be ordered), plus the delivery fee and minimum-order
    check. The ordering app shows these totals; prices sent by clients are
    never used.
    """

    permission_classes = [AllowAny]
    # Public and independent of the logged-in user, so it needs no login cookie
    # (and therefore no CSRF token) even though it is a POST.
    authentication_classes = []

    @extend_schema(request=CartQuoteInputSerializer, responses=CartQuoteSerializer)
    def post(self, request: Request, slug: str) -> Response:
        store = store_get(slug=slug)  # with opening hours, for the store's status
        data = CartQuoteInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        quote = quote_cart(
            store=store,
            fulfilment=data.validated_data["fulfilment"],
            lines=data.to_cart_lines(),
        )
        return Response(CartQuoteSerializer(quote).data)
