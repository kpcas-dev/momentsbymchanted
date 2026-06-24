class AppException(Exception):
    def __init__(self, message: str, status_code: int = 400, errors: list[dict] | None = None):
        self.message = message
        self.status_code = status_code
        self.errors = errors or []
        super().__init__(message)


class NotFoundError(AppException):
    def __init__(self, message: str = "Resource not found."):
        super().__init__(message, 404)


class ConflictError(AppException):
    def __init__(self, message: str):
        super().__init__(message, 409)


class ForbiddenError(AppException):
    def __init__(self, message: str = "You do not have permission to perform this action."):
        super().__init__(message, 403)
