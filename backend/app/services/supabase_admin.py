"""Supabase Admin API. Uses the service-role key, which must never leave the backend."""
import logging
from uuid import UUID

import httpx

from app.core.config import Settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)


class SupabaseAdmin:
    def __init__(self, settings: Settings):
        self.url = settings.supabase_url.rstrip("/")
        self.key = settings.supabase_service_role_key.get_secret_value()

    def delete_user(self, user_id: UUID) -> None:
        """Permanently deletes the auth user. Every user table cascades from auth.users."""
        if not self.url or not self.key:
            raise AppError("account_deletion_not_configured",
                           "Account deletion is not available right now. Nothing was deleted.", 503)
        try:
            response = httpx.delete(
                f"{self.url}/auth/v1/admin/users/{user_id}", timeout=15,
                headers={"apikey": self.key, "Authorization": f"Bearer {self.key}"})
        except httpx.HTTPError as exc:
            # The request may have reached Supabase, so do not claim that nothing happened.
            logger.error("Account deletion failed: %s", type(exc).__name__)
            raise AppError("account_deletion_failed",
                           "We couldn't confirm that your account was deleted. Please try again.", 503) from None
        # 404: an earlier attempt already deleted the user, so a retry succeeds.
        if response.is_success or response.status_code == 404:
            return
        logger.error("Account deletion failed: Supabase answered %s", response.status_code)
        raise AppError("account_deletion_failed", "Your account could not be deleted. Please try again.", 503)
