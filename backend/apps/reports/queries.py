"""
The numbers behind each report. Everything is worked out by the database
(counts and sums), except sharing order discounts over products, which
follows the order's own rules (see _item_discounts).

A sale is an order the store accepted: in progress or completed. Rejected,
unanswered and cancelled orders are "lost" and only appear as such.
"""

from collections import Counter, defaultdict
from dataclasses import replace
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import ExtractHour, ExtractIsoWeekDay, Lower, TruncDate
from django.utils.dates import WEEKDAYS
from django.utils.formats import date_format
from django.utils.translation import gettext as _

from apps.catalog.cart import Fulfilment
from apps.loyalty.models import (
    LoyaltyAccount,
    PointsTransaction,
    StampCardProgram,
    StampTransaction,
)
from apps.orders.models import (
    Channel,
    Order,
    OrderDiscount,
    OrderItem,
    OrderItemModifier,
    OrderStatus,
    PaymentMethod,
)
from apps.stores.hours import STORE_TIMEZONE
from apps.stores.models import Store

from .filters import Filters
from .tables import Minutes, Money, Report, Table, percent

S = OrderStatus
SALE_STATUSES = [S.ACCEPTED, S.READY, S.OUT_FOR_DELIVERY, S.COMPLETED]
LOST_STATUSES = [S.REJECTED, S.NOT_RESPONDED, S.CANCELLED]
ZERO = Decimal("0.00")


def orders_in(f: Filters):
    """All orders placed in the period, with the store / fulfilment / channel filters."""
    orders = Order.objects.filter(placed_at__gte=f.start, placed_at__lt=f.end)
    if f.store:
        orders = orders.filter(store=f.store)
    if f.fulfilment:
        orders = orders.filter(fulfilment=f.fulfilment)
    if f.channel:
        orders = orders.filter(channel=f.channel)
    return orders


def sales(f: Filters):
    return orders_in(f).filter(status__in=SALE_STATUSES)


def sales_before(f: Filters):
    """The sales before the period, with the same store / fulfilment / channel filters."""
    first_ever = date(2020, 1, 1)  # before the shop opened online (date.min overflows in UTC)
    return sales(replace(f, first_day=first_ever, last_day=f.first_day - timedelta(days=1)))


def _money(value) -> Money:
    return Money(value or ZERO)


def _totals(orders) -> dict:
    totals = orders.aggregate(
        orders=Count("id"),
        gross=Sum("subtotal"),
        discounts=Sum("discount_total"),
        delivery=Sum("delivery_fee"),
        net=Sum("total"),
    )
    return {key: value or (0 if key == "orders" else ZERO) for key, value in totals.items()}


def _average(amount: Decimal, count: int) -> Money:
    return Money(amount / count if count else ZERO)


# --- Overview ----------------------------------------------------------------------------


def overview(f: Filters) -> Report:
    sold = sales(f)
    t = _totals(sold)
    lost = orders_in(f).filter(status__in=LOST_STATUSES)
    lost_totals = lost.aggregate(count=Count("id"), value=Sum("total"))
    customers = _customers(f, sold)

    report = Report(
        title=_("Overview"),
        figures=[
            (_("Orders"), t["orders"]),
            (_("Sales before discounts"), _money(t["gross"])),
            (_("Discounts"), _money(t["discounts"])),
            (_("Delivery fees"), _money(t["delivery"])),
            (_("Revenue"), _money(t["net"])),
            (_("Average order"), _average(t["net"], t["orders"])),
            (_("Lost orders"), lost_totals["count"]),
            (_("Customers"), customers["total"]),
        ],
    )
    report.tables += [
        _breakdown(sold, "fulfilment", Fulfilment.choices, "fulfilment", _("Delivery or pickup")),
        _breakdown(sold, "channel", Channel.choices, "channel", _("Website or app")),
        _breakdown(sold, "payment_method", PaymentMethod.choices, "payment", _("Payment")),
        _per_day(f, sold),
        _customer_table(customers),
        _lost_table(lost, lost_totals),
        _rejection_reasons(lost),
    ]
    return report


def _breakdown(orders, field: str, choices, key: str, title: str) -> Table:
    labels = dict(choices)
    rows = orders.values(field).annotate(count=Count("id"), net=Sum("total")).order_by("-net")
    all_net = sum((row["net"] for row in rows), ZERO)
    return Table(
        key=key,
        title=title,
        columns=["", _("Orders"), _("Revenue"), _("Share of revenue")],
        rows=[
            [
                labels.get(row[field], row[field]),
                row["count"],
                _money(row["net"]),
                percent(row["net"], all_net),
            ]
            for row in rows
        ],
        bar_column=2,
    )


def _per_day(f: Filters, orders) -> Table:
    by_day = {
        row["day"]: row
        for row in orders.annotate(day=TruncDate("placed_at", tzinfo=STORE_TIMEZONE))
        .values("day")
        .annotate(count=Count("id"), net=Sum("total"))
    }
    rows = []
    for day in f.days():
        row = by_day.get(day, {})
        count = row.get("count", 0)
        net = row.get("net") or ZERO
        rows.append([date_format(day, "D d/m/Y"), count, _money(net), _average(net, count)])
    return Table(
        key="days",
        title=_("Per day"),
        columns=[_("Day"), _("Orders"), _("Revenue"), _("Average order")],
        rows=rows,
        bar_column=2,
    )


def _customer_key(user_id, email: str) -> str:
    return f"user:{user_id}" if user_id else f"email:{email.strip().lower()}"


def _customers(f: Filters, orders) -> dict:
    """Who bought in the period: new (first purchase ever) or returning, with an account or not."""
    in_period = {
        _customer_key(user_id, email): user_id is not None
        for user_id, email in orders.values_list("user_id", "customer_email")
    }
    users = [int(k[5:]) for k in in_period if k.startswith("user:")]
    emails = [k[6:] for k in in_period if k.startswith("email:")]
    earlier = {
        _customer_key(user_id, email)
        for user_id, email in Order.objects.filter(status__in=SALE_STATUSES, placed_at__lt=f.start)
        .annotate(email=Lower("customer_email"))
        .filter(Q(user_id__in=users) | Q(user__isnull=True, email__in=emails))
        .values_list("user_id", "email")
    }
    returning = sum(1 for key in in_period if key in earlier)
    registered = sum(1 for is_user in in_period.values() if is_user)
    return {
        "total": len(in_period),
        "new": len(in_period) - returning,
        "returning": returning,
        "registered": registered,
        "guests": len(in_period) - registered,
    }


def _customer_table(c: dict) -> Table:
    total = c["total"]
    return Table(
        key="customers",
        title=_("Customers"),
        columns=["", _("Customers"), _("Share")],
        rows=[
            [_("New (first order)"), c["new"], percent(c["new"], total)],
            [_("Returning"), c["returning"], percent(c["returning"], total)],
            [_("With an account"), c["registered"], percent(c["registered"], total)],
            [_("Guests"), c["guests"], percent(c["guests"], total)],
        ],
        note=_("A customer is an account, or a guest's email address."),
    )


def _lost_table(lost, totals) -> Table:
    labels = dict(OrderStatus.choices)
    rows = lost.values("status").annotate(count=Count("id"), value=Sum("total")).order_by("-count")
    return Table(
        key="lost",
        title=_("Lost orders"),
        columns=["", _("Orders"), _("Value")],
        rows=[[labels[row["status"]], row["count"], _money(row["value"])] for row in rows],
        total=[_("Total"), totals["count"], _money(totals["value"])] if rows else None,
    )


def _rejection_reasons(lost) -> Table:
    rows = (
        lost.filter(status=S.REJECTED)
        .exclude(rejection_reason="")
        .values("rejection_reason")
        .annotate(count=Count("id"))
        .order_by("-count")[:10]
    )
    return Table(
        key="reasons",
        title=_("Most common rejection reasons"),
        columns=[_("Reason"), _("Orders")],
        rows=[[row["rejection_reason"], row["count"]] for row in rows],
    )


# --- Per store ---------------------------------------------------------------------------


def per_store(f: Filters) -> Report:
    orders = orders_in(f)
    sale = Q(status__in=SALE_STATUSES)
    answered = ~Q(status=S.PENDING)
    rows = (
        orders.values("store_id")
        .annotate(
            sales=Count("id", filter=sale),
            gross=Sum("subtotal", filter=sale),
            discounts=Sum("discount_total", filter=sale),
            net=Sum("total", filter=sale),
            delivery=Count("id", filter=sale & Q(fulfilment=Fulfilment.DELIVERY)),
            app=Count("id", filter=sale & Q(channel=Channel.APP)),
            accepted=Count("id", filter=Q(accepted_at__isnull=False)),
            decided=Count("id", filter=answered),
            rejected=Count("id", filter=Q(status=S.REJECTED)),
            unanswered=Count("id", filter=Q(status=S.NOT_RESPONDED)),
            wait=Avg(
                ExpressionWrapper(F("accepted_at") - F("placed_at"), output_field=DurationField()),
                filter=Q(accepted_at__isnull=False),
            ),
        )
        .order_by("-net")
    )
    names = {store.id: store.name for store in Store.objects.all()}
    table = Table(
        key="stores",
        title=_("Per store"),
        columns=[
            _("Store"),
            _("Orders"),
            _("Sales before discounts"),
            _("Discounts"),
            _("Revenue"),
            _("Average order"),
            _("Delivery"),
            _("From the app"),
            _("Acceptance rate"),
            _("Rejections"),
            _("Not answered"),
            _("Time to accept"),
        ],
        note=_(
            "Acceptance rate: of the orders the store answered or let expire, how many it "
            "accepted. Time to accept: average minutes from placing to the store's acceptance."
        ),
    )
    total = Counter()
    for row in rows:
        net = row["net"] or ZERO
        table.rows.append(
            [
                names.get(row["store_id"], "?"),
                row["sales"],
                _money(row["gross"]),
                _money(row["discounts"]),
                _money(net),
                _average(net, row["sales"]),
                percent(row["delivery"], row["sales"]),
                percent(row["app"], row["sales"]),
                percent(row["accepted"], row["decided"]),
                row["rejected"],
                row["unanswered"],
                Minutes(Decimal(row["wait"].total_seconds()) / 60 if row["wait"] else None),
            ]
        )
        for key in ("sales", "delivery", "app", "accepted", "decided", "rejected", "unanswered"):
            total[key] += row[key]
        for key in ("gross", "discounts"):
            total[key] += row[key] or ZERO
        total["net"] += net
    if len(table.rows) > 1:
        table.total = [
            _("Total"),
            total["sales"],
            Money(total["gross"]),
            Money(total["discounts"]),
            Money(total["net"]),
            _average(total["net"], total["sales"]),
            percent(total["delivery"], total["sales"]),
            percent(total["app"], total["sales"]),
            percent(total["accepted"], total["decided"]),
            total["rejected"],
            total["unanswered"],
            "",
        ]
    return Report(title=_("Per store"), tables=[table])


# --- Products ----------------------------------------------------------------------------


def products(f: Filters) -> Report:
    sold = sales(f)
    items = list(
        OrderItem.objects.filter(order__in=sold).values(
            "id", "order_id", "product_id", "product_name", "quantity", "line_total"
        )
    )
    discounts = _item_discounts(sold, items)

    per_product: dict[int, dict] = {}
    for item in items:
        p = per_product.setdefault(
            item["product_id"],
            {
                "name": item["product_name"],
                "quantity": 0,
                "gross": ZERO,
                "discount": ZERO,
                "orders": set(),
            },
        )
        p["quantity"] += item["quantity"]
        p["gross"] += item["line_total"]
        p["discount"] += discounts.get(item["id"], ZERO)
        p["orders"].add(item["order_id"])

    all_net = sum((p["gross"] - p["discount"] for p in per_product.values()), ZERO)
    table = Table(
        key="products",
        title=_("Products"),
        columns=[
            _("Product"),
            _("Quantity"),
            _("Orders"),
            _("Sales before discounts"),
            _("Discount"),
            _("Net sales"),
            _("Average discount"),
            _("Share of sales"),
        ],
        bar_column=5,
        note=_(
            "Free products (stamp rewards, free-product coupons) count fully on that product; "
            "other discounts are shared over the order's products in proportion to their price. "
            "Free delivery is not a product discount."
        ),
    )
    ordered = sorted(per_product.values(), key=lambda p: p["gross"] - p["discount"], reverse=True)
    totals = {"quantity": 0, "gross": ZERO, "discount": ZERO}
    for p in ordered:
        net = p["gross"] - p["discount"]
        table.rows.append(
            [
                p["name"],
                p["quantity"],
                len(p["orders"]),
                Money(p["gross"]),
                Money(p["discount"]),
                Money(net),
                percent(p["discount"], p["gross"]),
                percent(net, all_net),
            ]
        )
        for key in totals:
            totals[key] += p[key]
    if table.rows:
        table.total = [
            _("Total"),
            totals["quantity"],
            sold.count(),
            Money(totals["gross"]),
            Money(totals["discount"]),
            Money(totals["gross"] - totals["discount"]),
            percent(totals["discount"], totals["gross"]),
            percent(1, 1),
        ]

    options = (
        OrderItemModifier.objects.filter(order_item__order__in=sold)
        .values("group_name", "modifier_name")
        .annotate(times=Sum("order_item__quantity"))
        .order_by("-times", "group_name", "modifier_name")[:40]
    )
    option_table = Table(
        key="options",
        title=_("Most chosen options"),
        columns=[_("Group"), _("Option"), _("Times")],
        rows=[[row["group_name"], row["modifier_name"], row["times"]] for row in options],
        bar_column=2,
    )
    return Report(title=_("Products"), tables=[table, option_table])


def _item_discounts(orders, items: list[dict]) -> dict[int, Decimal]:
    """
    Each item's share of its order's product discounts (free delivery is not one).
    A discount on a named product (a stamp reward, a free-product coupon) goes to
    that product's items; the rest is shared over all the order's items in
    proportion to their price. Shares are exact (not rounded to cents).
    """
    by_order: dict[int, list[dict]] = defaultdict(list)
    for item in items:
        by_order[item["order_id"]].append(item)
    shares: dict[int, Decimal] = defaultdict(lambda: ZERO)
    left: dict[int, Decimal] = {item["id"]: item["line_total"] for item in items}

    discounts = OrderDiscount.objects.filter(order__in=orders, applies_to_delivery=False).values(
        "order_id", "product_id", "amount"
    )
    general: dict[int, Decimal] = defaultdict(lambda: ZERO)
    for d in sorted(discounts, key=lambda d: d["product_id"] is None):  # named products first
        order_items = by_order.get(d["order_id"], [])
        targets = [i for i in order_items if d["product_id"] and i["product_id"] == d["product_id"]]
        amount = d["amount"]
        if targets:
            amount = _share(amount, targets, left, shares)
        general[d["order_id"]] += amount
    for order_id, amount in general.items():
        if amount > 0:
            _share(amount, by_order.get(order_id, []), left, shares)
    return dict(shares)


def _share(amount: Decimal, targets: list[dict], left: dict, shares: dict) -> Decimal:
    """Share amount over targets by what's left of their price; returns what didn't fit."""
    worth = sum((left[i["id"]] for i in targets), ZERO)
    if worth <= 0:
        return amount
    given = min(amount, worth)
    for i in targets:
        part = given * left[i["id"]] / worth
        shares[i["id"]] += part
        left[i["id"]] -= part
    return amount - given


# --- Discounts and loyalty ---------------------------------------------------------------


def discounts(f: Filters) -> Report:
    sold = sales(f)
    t = _totals(sold)
    with_discount = sold.filter(discount_total__gt=0)
    discounted = with_discount.count()

    report = Report(
        title=_("Discounts & loyalty"),
        figures=[
            (_("Discounts"), _money(t["discounts"])),
            (_("Orders with a discount"), percent(discounted, t["orders"])),
            (_("Average discount per order"), _average(t["discounts"], t["orders"])),
            (
                _("Average discount per discounted order"),
                _average(t["discounts"], discounted),
            ),
        ],
    )
    labels = dict(OrderDiscount.Source.choices)
    by_source = (
        OrderDiscount.objects.filter(order__in=sold)
        .values("source")
        .annotate(orders=Count("order", distinct=True), amount=Sum("amount"))
        .order_by("-amount")
    )
    report.tables.append(
        Table(
            key="sources",
            title=_("Discounts by kind"),
            columns=["", _("Orders"), _("Amount"), _("Share of discounts")],
            rows=[
                [
                    labels.get(r["source"], r["source"]),
                    r["orders"],
                    _money(r["amount"]),
                    percent(r["amount"], t["discounts"]),
                ]
                for r in by_source
            ],
            bar_column=2,
        )
    )
    report.tables.append(_stamps_table(sold))
    report.tables.append(_stamps_per_store_table(f, sold))
    report.tables.append(_points_table(sold))
    for source, key, title, field in [
        (OrderDiscount.Source.COUPON, "coupons", _("Coupons"), "code"),
        (OrderDiscount.Source.AUTOMATIC, "automatic", _("Automatic discounts"), "description"),
    ]:
        rows = (
            OrderDiscount.objects.filter(order__in=sold, source=source)
            .values(field)
            .annotate(orders=Count("order", distinct=True), amount=Sum("amount"))
            .order_by("-amount")
        )
        report.tables.append(
            Table(
                key=key,
                title=title,
                columns=[_("Code") if field == "code" else _("Discount"), _("Orders"), _("Amount")],
                rows=[[r[field], r["orders"], _money(r["amount"])] for r in rows],
            )
        )
    return report


def _stamps_table(sold) -> Table:
    tx = StampTransaction.objects.filter(order__in=sold)
    per_program = defaultdict(lambda: {"earned": 0, "used": 0, "rewards": 0, "value": ZERO})
    for row in tx.values("card__program_id", "kind").annotate(
        stamps=Sum("stamps"), count=Count("id")
    ):
        p = per_program[row["card__program_id"]]
        if row["kind"] == StampTransaction.Kind.EARN:
            p["earned"] += row["stamps"]
        elif row["kind"] == StampTransaction.Kind.REDEEM:
            p["used"] -= row["stamps"]
            p["rewards"] += row["count"]

    # The rewards' value: each order's stamp-reward discounts, matched to the
    # program it redeemed (by the free product when an order used two cards).
    programs = {p.id: p for p in StampCardProgram.objects.prefetch_related("reward_products")}
    redeemed: dict[int, list[int]] = defaultdict(list)
    for order_id, program_id in tx.filter(kind=StampTransaction.Kind.REDEEM).values_list(
        "order_id", "card__program_id"
    ):
        redeemed[order_id].append(program_id)
    for d in OrderDiscount.objects.filter(
        order__in=sold, source=OrderDiscount.Source.STAMP_REWARD
    ).values("order_id", "product_id", "amount"):
        candidates = redeemed.get(d["order_id"]) or [None]
        program_id = next(
            (
                pid
                for pid in candidates
                if pid in programs
                and any(p.id == d["product_id"] for p in programs[pid].reward_products.all())
            ),
            candidates[0],
        )
        per_program[program_id]["value"] += d["amount"]

    table = Table(
        key="stamps",
        title=_("Stamp cards"),
        columns=[
            _("Program"),
            _("Stamps given"),
            _("Rewards"),
            _("Stamps used"),
            _("Value of rewards"),
        ],
    )
    for program_id, p in sorted(per_program.items(), key=lambda kv: -kv[1]["earned"]):
        name = programs[program_id].name if program_id in programs else _("Unknown")
        table.rows.append([name, p["earned"], p["rewards"], p["used"], Money(p["value"])])
    return table


# Monday's gives a store 1 kg of coffee for every 50 stamp-card rewards (free
# products) given there: a marketing campaign that pays the stores back.
REWARDS_PER_KG_OF_COFFEE = 50


def _redeemed_per_store(orders) -> dict[int, dict]:
    """Per store: the stamp rewards given in these orders (one full card each) and their stamps."""
    return {
        row["order__store_id"]: {"rewards": row["rewards"], "stamps": -(row["stamps"] or 0)}
        for row in StampTransaction.objects.filter(
            order__in=orders, kind=StampTransaction.Kind.REDEEM
        )
        .values("order__store_id")
        .annotate(rewards=Count("id"), stamps=Sum("stamps"))
    }


def _stamps_per_store_table(f: Filters, sold) -> Table:
    """
    Stamp rewards per store, their value (and average), and the coffee owed for
    them. The rewards that didn't make a whole kilo before the period carry over
    into it, so no reward is ever lost between two reports.
    """
    redeemed = _redeemed_per_store(sold)
    before = _redeemed_per_store(sales_before(f))
    values = dict(
        OrderDiscount.objects.filter(order__in=sold, source=OrderDiscount.Source.STAMP_REWARD)
        .values("order__store_id")
        .annotate(value=Sum("amount"))
        .values_list("order__store_id", "value")
    )
    names = {store.id: store.name for store in Store.objects.all()}
    table = Table(
        key="stamps_stores",
        title=_("Stamps redeemed per store"),
        columns=[
            _("Store"),
            _("Rewards"),
            _("Stamps redeemed"),
            _("Value of rewards"),
            _("Average value per reward"),
            _("Rewards carried over"),
            _("Coffee (kg)"),
            _("Rewards left over"),
        ],
        note=_(
            "1 kg of coffee for every %(rewards)s rewards given at the store. Rewards that "
            "didn't make a whole kilo before this period are carried over and counted here; "
            "the rewards left over carry over to the next period by themselves."
        )
        % {"rewards": REWARDS_PER_KG_OF_COFFEE},
    )
    rows = []
    for store_id in redeemed.keys() | before.keys():
        now = redeemed.get(store_id, {"rewards": 0, "stamps": 0})
        carried = before.get(store_id, {"rewards": 0})["rewards"] % REWARDS_PER_KG_OF_COFFEE
        if not now["rewards"] and not carried:
            continue
        kilos, left = divmod(carried + now["rewards"], REWARDS_PER_KG_OF_COFFEE)
        value = values.get(store_id) or ZERO
        rows.append(
            [
                names.get(store_id, "?"),
                now["rewards"],
                now["stamps"],
                Money(value),
                Money(value / now["rewards"] if now["rewards"] else ZERO),  # (2.08 + 2.25) / 2
                carried,
                kilos,
                left,
            ]
        )
    table.rows = sorted(rows, key=lambda row: (-row[2], row[0]))
    if len(table.rows) > 1:
        rewards = sum(row[1] for row in table.rows)
        value = sum((row[3].value for row in table.rows), ZERO)
        table.total = [
            _("Total"),
            rewards,
            sum(row[2] for row in table.rows),
            Money(value),
            Money(value / rewards if rewards else ZERO),
            sum(row[5] for row in table.rows),
            sum(row[6] for row in table.rows),
            sum(row[7] for row in table.rows),
        ]
    return table


def _points_table(sold) -> Table:
    tx = PointsTransaction.objects.filter(order__in=sold)
    kinds = {
        row["kind"]: row["points"] or 0 for row in tx.values("kind").annotate(points=Sum("points"))
    }
    value = OrderDiscount.objects.filter(
        order__in=sold, source=OrderDiscount.Source.POINTS
    ).aggregate(v=Sum("amount"))["v"]
    balance = LoyaltyAccount.objects.aggregate(b=Sum("points_balance"))["b"] or 0
    K = PointsTransaction.Kind
    return Table(
        key="points",
        title=_("Points"),
        columns=["", _("Value")],
        rows=[
            [_("Points earned"), kinds.get(K.EARN, 0)],
            [_("Points used"), -kinds.get(K.REDEEM, 0)],
            [_("Discount from points"), _money(value)],
            [_("Points customers hold now (all stores)"), balance],
        ],
    )


# --- Hours and days ----------------------------------------------------------------------


def hours(f: Filters) -> Report:
    sold = sales(f)
    by_hour = {
        row["hour"]: row
        for row in sold.annotate(hour=ExtractHour("placed_at", tzinfo=STORE_TIMEZONE))
        .values("hour")
        .annotate(count=Count("id"), net=Sum("total"))
    }
    hour_rows = []
    if by_hour:
        for hour in range(min(by_hour), max(by_hour) + 1):
            row = by_hour.get(hour, {})
            count = row.get("count", 0)
            net = row.get("net") or ZERO
            hour_rows.append(
                [f"{hour:02d}:00–{hour + 1:02d}:00", count, _money(net), _average(net, count)]
            )

    by_weekday = {
        row["weekday"]: row
        for row in sold.annotate(weekday=ExtractIsoWeekDay("placed_at", tzinfo=STORE_TIMEZONE))
        .values("weekday")
        .annotate(count=Count("id"), net=Sum("total"))
    }
    day_rows = []
    for weekday in range(1, 8):  # Monday to Sunday
        row = by_weekday.get(weekday, {})
        count = row.get("count", 0)
        net = row.get("net") or ZERO
        day_rows.append([str(WEEKDAYS[weekday - 1]), count, _money(net), _average(net, count)])

    columns = [_("Orders"), _("Revenue"), _("Average order")]
    return Report(
        title=_("Hours & days"),
        tables=[
            Table(
                key="hours",
                title=_("Per hour"),
                columns=[_("Hour"), *columns],
                rows=hour_rows,
                bar_column=1,
            ),
            Table(
                key="weekdays",
                title=_("Per day of the week"),
                columns=[_("Day"), *columns],
                rows=day_rows,
                bar_column=1,
            ),
        ],
    )


REPORTS = {
    "overview": overview,
    "stores": per_store,
    "products": products,
    "discounts": discounts,
    "hours": hours,
}
