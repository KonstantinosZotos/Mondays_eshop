"""
The "Reports" pages in the admin. Superusers see them, and anyone given the
"Can view reports" permission. Read-only: nothing here changes data.
"""

from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.http import Http404, HttpResponse
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path
from django.utils.translation import gettext_lazy as _

from .filters import FilterForm, filters_from
from .models import Report
from .queries import REPORTS
from .tables import Table, is_number, show

TABS = [
    ("overview", _("Overview")),
    ("stores", _("Per store")),
    ("products", _("Products")),
    ("discounts", _("Discounts & loyalty")),
    ("hours", _("Hours & days")),
]


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    def has_view_permission(self, request, obj=None) -> bool:
        return request.user.is_active and request.user.has_perm("reports.view_reports")

    def has_module_permission(self, request) -> bool:
        return self.has_view_permission(request)

    def has_add_permission(self, request) -> bool:
        return False

    def has_change_permission(self, request, obj=None) -> bool:
        return False

    def has_delete_permission(self, request, obj=None) -> bool:
        return False

    def get_urls(self):
        view = self.admin_site.admin_view
        return [
            path("", view(self.start), name="reports_report_changelist"),
            path("<slug:name>/", view(self.report), name="reports_report_show"),
        ]

    def start(self, request):
        return redirect("admin:reports_report_show", name="overview")

    def report(self, request, name: str):
        if not self.has_view_permission(request):
            raise PermissionDenied
        build = REPORTS.get(name)
        if build is None:
            raise Http404
        form = FilterForm(request.GET or None)
        filters = filters_from(form)
        result = build(filters)

        download = request.GET.get("csv")
        if download:
            table = result.table(download)
            if table is None:
                raise Http404
            response = HttpResponse(table.to_csv(), content_type="text/csv; charset=utf-8")
            filename = f"{name}-{download}-{filters.first_day}-{filters.last_day}.csv"
            response["Content-Disposition"] = f'attachment; filename="{filename}"'
            return response

        query = request.GET.copy()
        query.pop("csv", None)
        context = {
            **self.admin_site.each_context(request),
            "opts": self.model._meta,
            "title": result.title,
            "tabs": TABS,
            "current": name,
            "form": form if form.is_bound else FilterForm(initial={"period": "month"}),
            "filters": filters,
            "figures": [(label, show(value)) for label, value in result.figures],
            "tables": [_table_view(table) for table in result.tables],
            "query": query.urlencode(),
        }
        return TemplateResponse(request, "admin/reports/report.html", context)


def _table_view(table: Table) -> dict:
    """A table ready for the template: shown values, numbers aligned right."""
    numeric = [is_number(v) for v in (table.rows[0] if table.rows else [])]

    def cells(row):
        return [{"text": show(v), "num": n} for v, n in zip(row, numeric, strict=True)]

    return {
        "table": table,
        "headers": [
            {"text": c, "num": n}
            for c, n in zip(table.columns, numeric or [False] * len(table.columns), strict=True)
        ],
        "rows": [
            {"cells": cells(row), "bar": bar}
            for row, bar in zip(table.rows, table.bars(), strict=True)
        ],
        "total": cells(table.total) if table.total else None,
    }
