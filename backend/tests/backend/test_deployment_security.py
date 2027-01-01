"""Synthetic deployment checks. No hosted resources or live credentials."""
from secrets import token_hex
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from minio.error import S3Error
from pydantic import ValidationError
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app.core.config import Settings
from app.core.deployment import HTTPSOnly, verify_private_bucket


def production(**overrides):
    values = dict(app_env="production", drishti_release=True, app_debug=True,
                  database_url=f"postgresql://svc:{token_hex(20)}@db/records?sslmode=verify-full",
                  jwt_secret_key=token_hex(32), minio_endpoint="objects.example.org", minio_secure=True, minio_access_key="capture-service",
                  minio_secret_key=token_hex(20), cors_origins=["https://portal.example.org"],
                  admin_bootstrap_password="", gemini_enabled=False, forwarded_allow_ips="127.0.0.1")
    return Settings(_env_file=None, **{**values, **overrides})


@pytest.mark.parametrize("override", [
    dict(app_env="development"), dict(app_env="produciton"), dict(minio_secure=False),
    dict(minio_endpoint=""), dict(admin_bootstrap_password="admin_example_secret_pass"), dict(minio_access_key=""), dict(minio_secret_key=""), dict(jwt_secret_key=""),
    dict(gemini_enabled=True, gemini_api_key=""), dict(forwarded_allow_ips="*"),
    dict(forwarded_allow_ips="0.0.0.0/0"), dict(cors_origins=[]),
    dict(cors_origins=["https://*.example.org"]), dict(cors_origins=["http://portal.example.org"]),
    dict(cors_origins=["https://user@portal.example.org"]), dict(cors_origins=["https://example.org/path"]),
])
def test_release_fails_closed(override):
    with pytest.raises(ValidationError):
        production(**override)


def test_secret_reuse_and_database_transport():
    config = production()
    assert not config.app_debug
    with pytest.raises(ValidationError):
        production(minio_secret_key=config.jwt_secret_key, jwt_secret_key=config.jwt_secret_key)
    for mode in ("require", "disable", "verify-ca", "verify-full&sslmode=disable"):
        with pytest.raises(ValidationError) as exc:
            production(database_url=config.database_url.replace("verify-full", mode))
        assert config.database_url not in str(exc.value)


def test_production_preflight_and_trusted_proxy():
    config = production()
    app = FastAPI()
    app.add_middleware(CORSMiddleware, allow_origins=config.cors_origins,
                       allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
    app.add_middleware(HTTPSOnly)
    client = TestClient(ProxyHeadersMiddleware(app, trusted_hosts="127.0.0.1"))
    path = "/api/auth/login"
    origin = config.cors_origins[0]
    headers = {"Origin": origin, "Access-Control-Request-Method": "POST",
               "Access-Control-Request-Headers": "content-type", "X-Forwarded-Proto": "https"}
    assert client.options(path, headers=headers).status_code == 400
    client = TestClient(ProxyHeadersMiddleware(app, trusted_hosts="testclient"))
    response = client.options(path, headers=headers)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin
    assert response.headers["access-control-allow-credentials"] == "true"
    denied = client.options(path, headers={**headers, "Origin": "https://other.example.org"})
    assert denied.status_code == 400 and "access-control-allow-origin" not in denied.headers


def test_bucket_must_exist_and_have_no_grants():
    client = Mock()
    adapter = SimpleNamespace(_get_client=lambda: client, bucket_name="test-evidence")
    client.bucket_exists.return_value = False
    with pytest.raises(RuntimeError):
        verify_private_bucket(adapter)
    client.bucket_exists.return_value = True
    for policy in ('{"Statement":[{"Effect":"Allow","Principal":"*"}]}', "invalid"):
        client.get_bucket_policy.return_value = policy
        with pytest.raises(RuntimeError):
            verify_private_bucket(adapter)
    client.get_bucket_policy.return_value = '{"Statement":[{"Effect":"Deny"}]}'
    verify_private_bucket(adapter)
    for code in ("AccessDenied", "NoSuchBucketPolicy"):
        client.get_bucket_policy.side_effect = S3Error(response=None, code=code, message="", resource="", request_id="", host_id="")
        if code == "AccessDenied":
            with pytest.raises(RuntimeError):
                verify_private_bucket(adapter)
        else:
            verify_private_bucket(adapter)
    client.make_bucket.assert_not_called()
