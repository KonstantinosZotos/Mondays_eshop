"""Public menu endpoint: visitors browse the menu before logging in."""

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.stores.selectors import store_get

from . import selectors
from .serializers import MenuSerializer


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
