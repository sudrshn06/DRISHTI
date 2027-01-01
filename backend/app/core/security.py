import logging
from uuid import uuid4
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError

from app.core.config import settings

logger = logging.getLogger(__name__)

# Argon2id password hasher (RFC 9106 recommended defaults)
_hasher = PasswordHasher(
    time_cost=2,
    memory_cost=65536,
    parallelism=1,
    hash_len=32
)

def hash_password(password: str) -> str:
    """
    Hashes a plaintext password using Argon2id.
    Never stores or returns plaintext.
    """
    if not password:
        raise ValueError("Password cannot be empty.")
    return _hasher.hash(password)

def password_needs_rehash(encoded: str) -> bool:
    """Policy inventory only. Password replacement remains an operator action."""
    return _hasher.check_needs_rehash(encoded)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verifies a plaintext password against an Argon2id hash.
    Safe against timing attacks.
    """
    if not plain_password or not hashed_password:
        return False
    try:
        return _hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False
    except Exception as e:
        logger.warning("Unexpected error during password verification")
        return False

def create_access_token(
    user_id: str,
    role: str,
    username: str,
    expires_delta: Optional[timedelta] = None,
    *, session_version: int = 0
) -> str:
    """
    Generates a cryptographically signed JWT access token containing only minimal necessary claims.
    Contains no passwords, secret keys, or inspection payloads.
    """
    secret = settings.jwt_secret_key
    if not secret:
        raise ValueError("JWT_SECRET_KEY is not configured in settings/environment.")

    now = datetime.now(timezone.utc)
    if expires_delta is not None:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.jwt_access_token_expire_minutes)

    payload = {
        "sub": user_id,
        "iss": "drishti-api",
        "aud": "drishti-portal",
        "jti": str(uuid4()),
        "ver": session_version,
        "username": username,
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp())
    }

    algorithm = settings.jwt_algorithm or "HS256"
    return jwt.encode(payload, secret, algorithm=algorithm)

def decode_access_token(token: str) -> Dict[str, Any]:
    """
    Decodes and verifies a JWT token against the configured secret key.
    Raises jwt.ExpiredSignatureError or jwt.InvalidTokenError on failure.
    """
    secret = settings.jwt_secret_key
    if not secret:
        raise ValueError("JWT_SECRET_KEY is not configured in settings/environment.")

    algorithm = settings.jwt_algorithm or "HS256"
    claims = jwt.decode(
        token, secret, algorithms=[algorithm], issuer="drishti-api", audience="drishti-portal",
        options={"require": ["exp", "sub", "iat", "iss", "aud", "jti", "ver"], "strict_aud": True},
    )
    if (any(type(claims[k]) is not int for k in ("iat", "exp", "ver"))
            or not 0 < claims["exp"] - claims["iat"] <= settings.jwt_access_token_expire_minutes * 60
            or not isinstance(claims["jti"], str) or not claims["jti"]):
        raise jwt.InvalidTokenError("Invalid session claims")
    return claims
