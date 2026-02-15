"""
Classe de base abstraite pour tous les connecteurs
"""
from abc import ABC, abstractmethod
import json
from typing import Dict, Any, Optional
from datetime import datetime, date, timedelta
from decimal import Decimal


class BaseConnector(ABC):
    def __init__(self, config: Dict[str, Any], credentials: Optional[str] = None):
        self.config = config
        self.credentials = credentials
        self._parse_credentials()
    
    def _parse_credentials(self):
        if self.credentials and isinstance(self.credentials, str):
            try:
                self.credentials = json.loads(self.credentials)
            except json.JSONDecodeError:
                pass
    
    @abstractmethod
    def test_connection(self) -> Dict[str, Any]:
        pass
    
    @abstractmethod
    def fetch_data(self, **kwargs) -> Dict[str, Any]:
        pass
    
    def _convert_to_json_serializable(self, obj: Any) -> Any:
        if isinstance(obj, (datetime, date)):
            return obj.isoformat()
        elif isinstance(obj, timedelta):
            return str(obj)
        elif isinstance(obj, Decimal):
            return float(obj)
        elif isinstance(obj, dict):
            return {key: self._convert_to_json_serializable(value) for key, value in obj.items()}
        elif isinstance(obj, list):
            return [self._convert_to_json_serializable(item) for item in obj]
        elif isinstance(obj, tuple):
            return tuple(self._convert_to_json_serializable(item) for item in obj)
        elif isinstance(obj, set):
            return [self._convert_to_json_serializable(item) for item in obj]
        elif hasattr(obj, '__dict__'):
            try:
                if hasattr(obj, 'keys'):
                    return {key: self._convert_to_json_serializable(obj[key]) for key in obj.keys()}
                return str(obj)
            except Exception:
                return str(obj)
        elif hasattr(obj, 'isoformat'):
            return obj.isoformat()
        return obj
    
    def normalize_data(self, data: Any) -> list:
        serializable_data = self._convert_to_json_serializable(data)
        if isinstance(serializable_data, list):
            return serializable_data
        if isinstance(serializable_data, dict):
            return [serializable_data]
        return []


class ConnectorFactory:
    _connectors = {}
    
    @classmethod
    def register(cls, connector_type: str, connector_class):
        cls._connectors[connector_type] = connector_class
    
    @classmethod
    def create_connector(cls, connector_type: str, config: Dict[str, Any], credentials: Optional[str] = None) -> BaseConnector:
        connector_class = cls._connectors.get(connector_type)
        if not connector_class:
            raise ValueError(f"Type de connecteur non supporté: {connector_type}")
        return connector_class(config, credentials)
