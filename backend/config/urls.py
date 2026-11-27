from django.contrib import admin
from django.urls import include, path
from django.db import connections
from django.http import JsonResponse
from django.db.utils import OperationalError


def health(request):
    try:
        connections["default"].ensure_connection()
    except OperationalError:
        return JsonResponse({"status": "error"}, status=503)
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("health/", health, name="health"),
    path("api/", include("apps.accounts.urls")),
    path("api/", include("apps.warehouse.urls")),
    path("api/", include("apps.reports.urls")),
]
