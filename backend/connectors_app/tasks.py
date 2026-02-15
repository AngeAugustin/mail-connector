"""
Tâches Celery pour l'exécution des connecteurs Email
"""
from celery import shared_task
from django.utils import timezone
from .models import Connector, ExecutionLog
from .services.encryption import encryption_service
from .connectors.base_connector import ConnectorFactory
from .connectors import *
import logging

logger = logging.getLogger(__name__)


@shared_task
def execute_connector_task(connector_id: int):
    try:
        connector = Connector.objects.get(pk=connector_id)
    except Connector.DoesNotExist:
        logger.error(f"Connecteur {connector_id} introuvable")
        return

    execution_log = ExecutionLog.objects.create(connector=connector, status='RUNNING')

    try:
        credentials = None
        if connector.encrypted_credentials:
            credentials = encryption_service.decrypt(connector.encrypted_credentials)

        connector_instance = ConnectorFactory.create_connector(
            connector_type=connector.type,
            config=connector.config,
            credentials=credentials
        )
        result = connector_instance.fetch_data()

        if result['success']:
            connector.status = 'ACTIVE'
            connector.last_execution = timezone.now()
            connector.save()
            fetched_data = result.get('data')
            records_count = result.get('count', 0)
            if fetched_data is None:
                fetched_data = []
            elif not isinstance(fetched_data, list):
                fetched_data = [fetched_data] if fetched_data else []
            execution_log.complete(
                status='SUCCESS',
                records_count=records_count,
                details=result.get('details', {}),
                fetched_data=fetched_data
            )
            logger.info(f"Connecteur {connector_id} exécuté: {records_count} enregistrements")
        else:
            connector.status = 'ERROR'
            connector.save()
            execution_log.complete(
                status='ERROR',
                error_message=result.get('error', 'Erreur inconnue'),
                details=result.get('details', {})
            )
            logger.error(f"Connecteur {connector_id}: {result.get('error')}")

    except Exception as e:
        logger.exception(f"Connecteur {connector_id}: {e}")
        connector.status = 'ERROR'
        connector.save()
        execution_log.complete(status='ERROR', error_message=str(e))


@shared_task
def execute_scheduled_connectors():
    """Exécute les connecteurs planifiés (Celery Beat)."""
    from datetime import datetime
    from croniter import croniter

    connectors = Connector.objects.filter(status='ACTIVE', schedule_enabled=True)
    executed_count = 0
    now = timezone.now()

    for connector in connectors:
        if not connector.schedule_cron or not connector.schedule_cron.strip():
            continue
        try:
            cron = croniter(connector.schedule_cron, now)
            if not connector.last_execution:
                should_execute = True
            else:
                cron.set_current(connector.last_execution)
                next_execution = cron.get_next(datetime)
                if (now - next_execution).total_seconds() >= -60:
                    should_execute = True
                else:
                    should_execute = False
        except Exception as e:
            logger.error(f"Cron connecteur {connector.id}: {e}")
            continue
        if should_execute:
            execute_connector_task.delay(connector.id)
            executed_count += 1

    if executed_count > 0:
        logger.info(f"Planifiés: {executed_count} connecteur(s)")
    return executed_count
