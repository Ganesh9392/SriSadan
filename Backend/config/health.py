"""Health and readiness endpoints."""

from django.db import connections
from django.db.utils import OperationalError
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@extend_schema(responses={200: OpenApiTypes.OBJECT})
@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def health_view(request):
    """Liveness probe."""
    return Response({"status": "ok"}, status=status.HTTP_200_OK)


@extend_schema(responses={200: OpenApiTypes.OBJECT, 503: OpenApiTypes.OBJECT})
@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([])
def ready_view(request):
    """Readiness probe checking SQLite database connectivity."""
    try:
        with connections["default"].cursor() as cursor:
            cursor.execute("SELECT 1;")
            cursor.fetchone()
    except OperationalError:
        return Response({"status": "unavailable"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"status": "ready"}, status=status.HTTP_200_OK)
