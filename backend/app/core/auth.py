"""Supabase access-token verification.

New Supabase projects sign tokens with an asymmetric key published as a JWKS.
Older projects use a shared HS256 secret. The accepted key type is fixed per
algorithm, so a token can never choose to be checked against the wrong key.
"""
from functools import cached_property
from uuid import UUID

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from app.core.config import Settings
from app.core.errors import AppError

ASYMMETRIC = ("ES256", "RS256", "EdDSA")
bearer = HTTPBearer(auto_error=False)


class CurrentUser(BaseModel):
    id: UUID
    email: str | None = None


def unauthorized() -> AppError:
    return AppError("unauthorized", "Please sign in again.", 401)


class TokenVerifier:
    def __init__(self, settings: Settings):
        self.url = settings.supabase_url.rstrip("/")
        self.secret = settings.supabase_jwt_secret.get_secret_value()

    @cached_property
    def jwks(self) -> jwt.PyJWKClient:
        return jwt.PyJWKClient(f"{self.url}/auth/v1/.well-known/jwks.json",
                               cache_jwk_set=True, lifespan=600, timeout=10)

    def signing_key(self, token: str, algorithm: str | None):
        if algorithm == "HS256" and self.secret:
            return self.secret
        if algorithm in ASYMMETRIC and self.url:
            return self.jwks.get_signing_key_from_jwt(token).key
        raise unauthorized()

    def verify(self, token: str) -> CurrentUser:
        if not self.url and not self.secret:
            raise AppError("auth_not_configured", "Set SUPABASE_URL on the backend.", 503)
        try:
            algorithm = jwt.get_unverified_header(token).get("alg")
            claims = jwt.decode(
                token, self.signing_key(token, algorithm), algorithms=[algorithm],
                audience="authenticated",
                issuer=f"{self.url}/auth/v1" if self.url else None,
                options={"require": ["exp", "aud", "sub"]},
            )
            return CurrentUser(id=UUID(claims["sub"]), email=claims.get("email") or None)
        except jwt.PyJWKClientConnectionError:
            raise AppError("auth_unavailable", "Sign-in could not be checked. Please retry.", 503) from None
        except (jwt.PyJWTError, ValueError, TypeError, AttributeError):
            raise unauthorized() from None


def get_current_user(
    request: Request, credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> CurrentUser:
    if credentials is None:
        raise unauthorized()
    return request.app.state.verifier.verify(credentials.credentials)
