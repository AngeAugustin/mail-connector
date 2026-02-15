"""
Service de chiffrement des credentials avec Fernet
"""
from cryptography.fernet import Fernet
from django.conf import settings
import logging

logger = logging.getLogger(__name__)


class EncryptionService:
    def __init__(self):
        self.fernet_key = getattr(settings, 'FERNET_KEY', None)
        self.cipher = None
        if self.fernet_key:
            if isinstance(self.fernet_key, str):
                try:
                    self.fernet_key = self.fernet_key.encode()
                except Exception:
                    pass
            try:
                self.cipher = Fernet(self.fernet_key)
            except Exception as e:
                logger.warning(f"FERNET_KEY invalide: {e}")
                self.cipher = None
        else:
            logger.warning("FERNET_KEY non configurée.")

    def encrypt(self, data: str) -> str:
        if not self.cipher:
            raise ValueError("FERNET_KEY non initialisée.")
        if not data:
            return ""
        return self.cipher.encrypt(data.encode()).decode()

    def decrypt(self, encrypted_data: str) -> str:
        if not self.cipher:
            raise ValueError("FERNET_KEY non initialisée.")
        if not encrypted_data:
            return ""
        return self.cipher.decrypt(encrypted_data.encode()).decode()


encryption_service = EncryptionService()
