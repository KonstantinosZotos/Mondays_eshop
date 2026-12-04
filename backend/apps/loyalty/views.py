"""The customer's points and stamp cards (account page)."""

from decimal import Decimal

from django.db.models import QuerySet
from drf_spectacular.utils import extend_schema
from rest_framework.generics import ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PointsTransaction, StampCard
from .rules import points_to_next_reward, usable_value
from .serializers import MyPointsSerializer, PointsTransactionSerializer
from .services import account_for, expires_on, program_active
from .stamp_services import active_programs
from .stamp_services import expires_on as stamps_expire_on


class MyPointsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=MyPointsSerializer)
    def get(self, request: Request) -> Response:
        program = program_active()
        account = account_for(request.user)
        history = account.transactions.select_related("order")
        data = {
            "program": program,
            "balance": account.points_balance,
            "balance_value": usable_value(program, account.points_balance)
            if program
            else Decimal("0.00"),
            "points_to_next_reward": points_to_next_reward(program, account.points_balance)
            if program
            else None,
            "member_code": account.member_code,
            "expires_on": expires_on(account, program) if program else None,
            "history": history[:3],
            "history_count": history.count(),
            "stamp_cards": self._stamp_cards(request.user),
        }
        return Response(MyPointsSerializer(data).data)

    @staticmethod
    def _stamp_cards(user) -> list[dict]:
        programs = active_programs()
        cards = {card.program_id: card for card in StampCard.objects.filter(user=user)}
        result = []
        for program in programs:
            card = cards.get(program.pk)
            stamps = card.stamps_balance if card else 0
            result.append(
                {
                    "program_id": program.pk,
                    "name": program.name,
                    "stamps": stamps,
                    "stamps_required": program.stamps_required,
                    "rewards": [p.name for p in program.reward_products.all()]
                    + [c.name for c in program.reward_categories.all()],
                    "valid_until": program.valid_until,
                    "expires_on": stamps_expire_on(
                        stamps, card.last_activity_at if card else None, program
                    ),
                }
            )
        return result


class HistoryPagination(PageNumberPagination):
    page_size = 10


class MyPointsHistoryView(ListAPIView):
    """The customer's whole points history, newest first, 10 per page."""

    permission_classes = [IsAuthenticated]
    serializer_class = PointsTransactionSerializer
    pagination_class = HistoryPagination

    def get_queryset(self) -> QuerySet[PointsTransaction]:
        return account_for(self.request.user).transactions.select_related("order")
