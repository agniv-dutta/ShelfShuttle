from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None

    if isinstance(response.data, dict) and "detail" not in response.data:
        fields = response.data
        message = "Request validation failed."
        code = "VALIDATION_ERROR"
    elif isinstance(response.data, dict):
        detail = response.data.get("detail", "Request failed.")
        message = str(detail)
        code = getattr(detail, "code", "REQUEST_ERROR")
        fields = {}
    else:
        message, code, fields = str(response.data), "REQUEST_ERROR", {}

    status_codes = {
        400: "VALIDATION_ERROR",
        401: "UNAUTHENTICATED",
        403: "FORBIDDEN",
        404: "NOT_FOUND",
        405: "METHOD_NOT_ALLOWED",
        409: "CONFLICT",
    }
    if response.status_code in status_codes:
        code = status_codes[response.status_code]
    response.data = {"error": {"code": str(code).upper(), "message": message, "fields": fields}}
    return response


class DomainError(APIException):
    status_code = 400
    default_code = "VALIDATION_ERROR"
    default_detail = "Request validation failed."

    def __init__(self, code, message, status_code=400, fields=None):
        self.status_code = status_code
        self.error_code = code
        self.fields = fields or {}
        super().__init__(detail=message, code=code)


def api_domain_exception_handler(exc, context):
    response = api_exception_handler(exc, context)
    if response is not None and isinstance(exc, DomainError):
        response.data = {"error": {
            "code": exc.error_code, "message": str(exc.detail), "fields": exc.fields,
        }}
    return response
