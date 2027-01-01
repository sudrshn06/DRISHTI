"""
DRISHTI Backend — FastAPI Application Entry Point

Evidence-first packaged commodity inspection and regulatory decision-support platform.
"""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.audit import audit_request
from app.core.config import settings
from app.core.request_limits import RequestLimits
from app.api.routes import health

app = FastAPI(
    title="DRISHTI API",
    description=(
        "Evidence-first packaged commodity inspection and regulatory "
        "decision-support platform."
    ),
    version="0.1.0",
    docs_url=None if settings.production else "/api/docs",
    redoc_url=None if settings.production else "/api/redoc",
    openapi_url=None if settings.production else "/api/openapi.json",
)

app.middleware("http")(audit_request)


@app.middleware("http")
async def protect_authenticated_data(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/auth/") or "authorization" in request.headers:
        response.headers.setdefault("Cache-Control", "private, no-store")
    return response


app.add_middleware(RequestLimits)
# CORS — explicit development origins; keep credentialed requests origin-bound
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["Content-Disposition", "Retry-After", "X-Request-ID"],
)

if settings.production:
    from app.core.deployment import HTTPSOnly

    app.add_middleware(HTTPSOnly)


@app.middleware("http")
async def browser_security(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if settings.production:
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        if request.url.scheme == "https":
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


@app.on_event("startup")
def startup_event():
    from app.db.session import SessionLocal
    from app.services.rag_ingestion_service import seed_approved_corpus
    if settings.production:
        from app.core.deployment import verify_private_bucket
        from app.services.storage_adapter import default_storage_adapter

        verify_private_bucket(default_storage_adapter)
    db = SessionLocal()
    try:
        seed_approved_corpus(db)
    finally:
        db.close()

from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Invalid request parameters."
            }
        },
    )

@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    headers = getattr(exc, "headers", None)
    if isinstance(exc.detail, dict) and "error" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail, headers=headers)
    
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "detail": str(exc.detail),
            "error": {
                "code": "HTTP_ERROR",
                "message": str(exc.detail)
            }
        },
        headers=headers
    )

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred."
            }
        },
    )

# --- Routers ---
app.include_router(health.router, prefix="/api", tags=["Health"])

# Import here to avoid circular imports if any, and router registration
from app.api.routes import ocr
app.include_router(ocr.router, prefix="/api/ocr", tags=["OCR"])

from app.api.routes import dashboard
app.include_router(dashboard.router, prefix="/api", tags=["Dashboard"])

from app.api.routes import inspections
app.include_router(inspections.router, prefix="/api/inspections", tags=["Inspections"])

from app.api.routes import auth
app.include_router(auth.router, prefix="/api", tags=["Auth"])

from app.api.routes import rag
app.include_router(rag.router, prefix="/api/rag", tags=["RAG"])
