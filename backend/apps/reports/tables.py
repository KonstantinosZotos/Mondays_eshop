"""
What a report is made of: headline figures and tables. Values keep their type
(money, percent, count...) so the same table can be shown in the admin (Greek
formatting: 1.234,50 €) and downloaded as a CSV file that Greek Excel opens
correctly (semicolons, decimal comma, no currency sign).
"""

import csv
import io
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

from django.utils.formats import number_format

CENT = Decimal("0.01")
TENTH = Decimal("0.1")


@dataclass(frozen=True)
class Money:
    value: Decimal

    def show(self) -> str:
        amount = self.value.quantize(CENT, ROUND_HALF_UP)
        return f"{number_format(amount, 2, force_grouping=True)} €"

    def csv(self) -> str:
        return f"{self.value.quantize(CENT, ROUND_HALF_UP)}".replace(".", ",")


@dataclass(frozen=True)
class Percent:
    value: Decimal | None  # None: nothing to divide (no orders)

    def show(self) -> str:
        if self.value is None:
            return "–"
        return f"{number_format(self.value.quantize(TENTH, ROUND_HALF_UP), 1)} %"

    def csv(self) -> str:
        if self.value is None:
            return ""
        return f"{self.value.quantize(TENTH, ROUND_HALF_UP)}".replace(".", ",")


@dataclass(frozen=True)
class Minutes:
    value: Decimal | None

    def show(self) -> str:
        return "–" if self.value is None else f"{number_format(self.value.quantize(TENTH), 1)}′"

    def csv(self) -> str:
        return "" if self.value is None else f"{self.value.quantize(TENTH)}".replace(".", ",")


def is_number(value) -> bool:
    """Numbers are aligned right; text (also translated text) left."""
    return isinstance(value, (int, Decimal, Money, Percent, Minutes)) and not isinstance(
        value, bool
    )


def show(value) -> str:
    if hasattr(value, "show"):
        return value.show()
    if isinstance(value, int):
        return number_format(value, force_grouping=True)
    return str(value)


def csv_value(value) -> str:
    return value.csv() if hasattr(value, "csv") else str(value)


def percent(part, whole) -> Percent:
    """part as a percentage of whole."""
    if not whole:
        return Percent(None)
    return Percent(Decimal(part) * 100 / Decimal(whole))


@dataclass
class Table:
    key: str  # for the CSV download link
    title: str
    columns: list[str]
    rows: list[list] = field(default_factory=list)
    total: list | None = None  # a totals row, shown in bold
    bar_column: int | None = None  # draw a bar from this column's values
    note: str = ""

    def bars(self) -> list[int]:
        """Each row's bar width, 0-100, relative to the largest value."""
        if self.bar_column is None:
            return [0] * len(self.rows)
        values = [_number(row[self.bar_column]) for row in self.rows]
        top = max(values, default=0)
        return [round(v * 100 / top) if top else 0 for v in values]

    def to_csv(self) -> str:
        out = io.StringIO()
        writer = csv.writer(out, delimiter=";")
        writer.writerow(self.columns)
        for row in self.rows + ([self.total] if self.total else []):
            writer.writerow([csv_value(v) for v in row])
        return "﻿" + out.getvalue()  # the BOM makes Excel read it as UTF-8 (Greek)


def _number(value) -> Decimal:
    if isinstance(value, (Money, Percent, Minutes)):
        return value.value or Decimal(0)
    return Decimal(value) if isinstance(value, (int, Decimal)) else Decimal(0)


@dataclass
class Report:
    title: str
    figures: list[tuple[str, object]] = field(default_factory=list)  # headline numbers
    tables: list[Table] = field(default_factory=list)

    def table(self, key: str) -> Table | None:
        return next((t for t in self.tables if t.key == key), None)
