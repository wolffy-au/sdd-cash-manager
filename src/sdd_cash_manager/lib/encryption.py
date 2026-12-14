"""Encryption helpers for sensitive fields stored by sdd-cash-manager.

Uses AES-256-GCM directly rather than `cryptography.fernet.Fernet`: Fernet
hard-codes AES-128-CBC + HMAC-SHA256 internally, which does not meet the
project's AES-256-at-rest requirement. The SHA-256 key derivation below
already yields a 32-byte digest, which is exactly the key size AES-256 needs.

Note: this changes the on-disk token format. Any value encrypted by the
previous Fernet-based cipher cannot be decrypted by this implementation;
there is no production data yet, so no migration path is provided.
"""

from __future__ import annotations

import base64
import hashlib
import os
from typing import Final

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from sdd_cash_manager.core.config import settings

_NONCE_LENGTH_BYTES: Final[int] = 12


class SensitiveDataCipher:
    """AES-256-GCM cipher with a key derived from the configured secret."""

    def __init__(self, key: str | None = None) -> None:
        secret = key or settings.encryption_key
        self._key: Final[bytes] = hashlib.sha256(secret.encode("utf-8")).digest()
        self._aesgcm: Final[AESGCM] = AESGCM(self._key)

    def encrypt(self, plaintext: str) -> str:
        """Encrypt a plaintext string and return a nonce-prefixed token."""
        nonce = os.urandom(_NONCE_LENGTH_BYTES)
        ciphertext = self._aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
        return base64.urlsafe_b64encode(nonce + ciphertext).decode("utf-8")

    def decrypt(self, token: str) -> str:
        """Decrypt a token previously created by this cipher."""
        try:
            raw = base64.urlsafe_b64decode(token.encode("utf-8"))
            nonce, ciphertext = raw[:_NONCE_LENGTH_BYTES], raw[_NONCE_LENGTH_BYTES:]
            return self._aesgcm.decrypt(nonce, ciphertext, None).decode("utf-8")
        except (InvalidTag, ValueError) as exc:
            raise ValueError("Unable to decrypt sensitive value") from exc
