"""The customer's points (account page)."""

from decimal import Decimal

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .rules import points_value
from .serializers import MyPointsSerializer
from .services import account_for, expires_on, program_active


class MyPointsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=MyPointsSerializer)
    def get(self, request: Request) -> Response:
        program = program_active()
        account = account_for(request.user)
        history = account.transactions.select_related("order")[:20]
        data = {
            "program": program,
            "balance": account.points_balance,
            "balance_value": points_value(program, account.points_balance)
            if program
            else Decimal("0.00"),
            "member_code": account.member_code,
            "expires_on": expires_on(account, program) if program else None,
            "history": history,
        }
        return Response(MyPointsSerializer(data).data)
