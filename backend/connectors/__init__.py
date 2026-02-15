# Expose Celery app so that "celery -A connectors" finds it
from .celery_app import app as celery

__all__ = ['celery']
