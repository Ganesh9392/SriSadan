"""Consistent machine-readable API error formatting."""

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler


class ConflictError(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "The request conflicts with the current state of the resource."
    default_code = "conflict"


def _flatten_errors(detail):
    if isinstance(detail, dict):
        result = {}
        for key, value in detail.items():
            if isinstance(value, list):
                result[key] = [str(item) for item in value]
            elif isinstance(value, dict):
                result[key] = _flatten_errors(value)
            else:
                result[key] = [str(value)]
        return result
    if isinstance(detail, list):
        return {"non_field_errors": [str(item) for item in detail]}
    return {"non_field_errors": [str(detail)]}


def custom_exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        if hasattr(exc, "message_dict"):
            exc = ValidationError(exc.message_dict)
        else:
            exc = ValidationError(exc.messages)

    response = exception_handler(exc, context)
    if response is None:
        return None

    code = getattr(exc, "default_code", "error")
    if hasattr(exc, "get_codes"):
        raw_codes = exc.get_codes()
        if isinstance(raw_codes, str):
            code = raw_codes

    if isinstance(exc, ValidationError):
        code = "validation_error"
        message = "Please correct the submitted information."
        errors = _flatten_errors(response.data)
    else:
        detail = response.data.get("detail") if isinstance(response.data, dict) else response.data
        message = str(detail) if detail else "Request could not be completed."
        errors = {}
        if isinstance(response.data, dict):
            extra = {k: v for k, v in response.data.items() if k != "detail"}
            if extra:
                errors = _flatten_errors(extra)

    response.data = {
        "code": code,
        "message": message,
        "errors": errors,
    }
    return response
