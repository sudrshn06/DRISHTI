"""Production-only transport and pre-provisioned bucket checks."""
import json

from minio.error import S3Error
from starlette.responses import JSONResponse


class HTTPSOnly:
    """Use the ASGI scheme established by the server's trusted proxy configuration."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["scheme"] != "https":
            response = JSONResponse({"detail": "HTTPS required."}, status_code=400)
            await response(scope, receive, send)
            return
        await self.app(scope, receive, send)


def verify_private_bucket(adapter):
    # Provision permissions on the service identity. No bucket-level grants.
    try:
        client = adapter._get_client()
        if client is None or not client.bucket_exists(adapter.bucket_name):
            raise RuntimeError
        try:
            policy = client.get_bucket_policy(adapter.bucket_name)
        except S3Error as exc:
            if exc.code == "NoSuchBucketPolicy":
                return
            raise
        statements = json.loads(policy)["Statement"]
        if not isinstance(statements, list) or any(s["Effect"] != "Deny" for s in statements):
            raise RuntimeError
    except Exception:
        raise RuntimeError("Cannot confirm a private, pre-provisioned capture bucket.") from None
