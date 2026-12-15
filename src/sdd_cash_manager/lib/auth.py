"""JWT authentication and RBAC helpers for the sdd-cash-manager API."""

from __future__ import annotations

import logging
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Any

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from pydantic import BaseModel, Field

from sdd_cash_manager.core.config import settings
from sdd_cash_manager.lib.security_events import SecurityEvent, log_security_event

logger = logging.getLogger(__name__)

_bearer = HTTPBearer(auto_error=False)
_bearer_dependency = Depends(_bearer)


def _generate_ephemeral_rsa_keypair() -> tuple[str, str]:
    """Generate a per-process RSA keypair for RS256 signing.

    Only used when no explicit key pair is configured. Tokens signed with an
    ephemeral key do not verify across process restarts or multiple workers
    (e.g. Gunicorn with several Uvicorn workers) — production deployments
    MUST set SDD_CASH_MANAGER_JWT_PRIVATE_KEY/JWT_PUBLIC_KEY explicitly.
    """
    # Accepted risk (Snyk Code 48eec8d9, "non-post-quantum cryptography", LOW):
    # RS256 is deliberate (T059). JWT/PyJWT have no standardised post-quantum
    # signature algorithm, and access tokens are short-lived, so "harvest now,
    # break later" does not apply. Re-review when a PQ JOSE alg is standardised.
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")
    public_pem = (
        private_key.public_key()
        .public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode("utf-8")
    )
    return private_pem, public_pem


def _resolve_signing_keys() -> tuple[str, str]:
    if settings.jwt_private_key and settings.jwt_public_key:
        return settings.jwt_private_key, settings.jwt_public_key
    logger.warning(
        "SDD_CASH_MANAGER_JWT_PRIVATE_KEY/SDD_CASH_MANAGER_JWT_PUBLIC_KEY not configured; "
        "generating an ephemeral RSA keypair for this process. Tokens will not verify "
        "across restarts or multiple workers — set explicit keys in production."
    )
    return _generate_ephemeral_rsa_keypair()


_JWT_PRIVATE_KEY, _JWT_PUBLIC_KEY = _resolve_signing_keys()


class Role(str, Enum):
    """Supported RBAC roles."""

    VIEWER = "viewer"
    OPERATOR = "operator"
    ADMIN = "admin"


_ROLE_HIERARCHY = {
    Role.VIEWER: {Role.VIEWER, Role.OPERATOR, Role.ADMIN},
    Role.OPERATOR: {Role.OPERATOR, Role.ADMIN},
    Role.ADMIN: {Role.ADMIN},
}


class TokenPayload(BaseModel):
    """Decoded JWT payload for a request context."""

    subject: str
    roles: list[Role] = Field(default_factory=list)
    issued_at: datetime | None = None


_DEFAULT_TOKEN = TokenPayload(subject="system", roles=[Role.ADMIN])


def _decode_token(token: str) -> TokenPayload:
    """Decode the provided JWT string into a structured payload."""
    try:
        payload = jwt.decode(token, _JWT_PUBLIC_KEY, algorithms=[settings.jwt_algorithm])
    except InvalidTokenError as exc:
        log_security_event(
            SecurityEvent.AUTHENTICATION_FAILURE,
            "Invalid authentication token provided",
        )
        raise HTTPException(status_code=401, detail="Invalid authentication credentials") from exc

    subject = payload.get("sub")
    if not subject:
        raise HTTPException(status_code=401, detail="Token missing subject")

    raw_roles = payload.get("roles", [])
    if not isinstance(raw_roles, list):
        raise HTTPException(status_code=401, detail="Token roles are malformed")

    normalized_roles: list[Role] = []
    for raw_role in raw_roles:
        try:
            normalized_roles.append(Role(raw_role))
        except ValueError:
            continue

    issued_at = payload.get("iat")
    issued_at_dt = datetime.fromtimestamp(issued_at, timezone.utc) if isinstance(issued_at, (int, float)) else None

    return TokenPayload(subject=subject, roles=normalized_roles, issued_at=issued_at_dt)


def _security_enabled() -> bool:
    return settings.security_enabled


def require_token(credentials: HTTPAuthorizationCredentials | None = _bearer_dependency) -> TokenPayload:
    """Return the decoded token when security is active or the default token otherwise."""
    if not _security_enabled():
        return _DEFAULT_TOKEN

    if credentials is None:
        log_security_event(
            SecurityEvent.AUTHENTICATION_FAILURE,
            "Missing credentials for secured endpoint",
        )
        raise HTTPException(status_code=401, detail="Missing credentials")

    return _decode_token(credentials.credentials)


_TOKEN_DEPENDENCY = Depends(require_token)


def require_role(required_role: Role) -> Callable[..., TokenPayload]:
    """Return a dependency enforcing the given RBAC role."""

    def _dependency(token: TokenPayload = _TOKEN_DEPENDENCY) -> TokenPayload:
        if not _security_enabled():
            return token

        allowed_roles = _ROLE_HIERARCHY.get(required_role, {required_role})
        if not any(role in allowed_roles for role in token.roles):
            log_security_event(
                SecurityEvent.AUTHORIZATION_FAILURE,
                "Insufficient privileges for secured endpoint",
                user_id=token.subject,
            )
            raise HTTPException(status_code=403, detail="Insufficient privileges")
        return token

    return _dependency


def create_access_token(
    subject: str,
    roles: list[Role],
    expires_delta: timedelta | None = None,
) -> str:
    """Create a signed JWT for the requested roles."""
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": subject,
        "roles": [role.value for role in roles],
        "iat": int(now.timestamp()),
    }
    if expires_delta is not None:
        payload["exp"] = int((now + expires_delta).timestamp())
    return jwt.encode(payload, _JWT_PRIVATE_KEY, algorithm=settings.jwt_algorithm)
