import base64
from django.http import HttpResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from .models import Connector, ExecutionLog
from .serializers import ConnectorSerializer, ConnectorCreateSerializer, ExecutionLogSerializer
from .services.encryption import encryption_service
from .connectors.base_connector import ConnectorFactory
from .connectors import *
from .tasks import execute_connector_task
import logging
import json

logger = logging.getLogger(__name__)


class ConnectorViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = ConnectorSerializer

    def get_queryset(self):
        return Connector.objects.filter(created_by=self.request.user)

    def get_serializer_class(self):
        if self.action == 'create':
            return ConnectorCreateSerializer
        return ConnectorSerializer

    @action(detail=True, methods=['post'])
    def test_connection(self, request, pk=None):
        connector = get_object_or_404(Connector, pk=pk, created_by=request.user)
        try:
            credentials = None
            if connector.encrypted_credentials:
                credentials = encryption_service.decrypt(connector.encrypted_credentials)
            connector_instance = ConnectorFactory.create_connector(
                connector_type=connector.type,
                config=connector.config,
                credentials=credentials
            )
            result = connector_instance.test_connection()
            if result['success']:
                connector.status = 'ACTIVE'
                connector.save()
                return Response({
                    'success': True,
                    'message': 'Connexion réussie',
                    'details': result.get('details', {})
                })
            connector.status = 'ERROR'
            connector.save()
            return Response({
                'success': False,
                'message': result.get('error', 'Erreur de connexion'),
                'details': result.get('details', {})
            }, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.error(f"Test connexion: {e}")
            connector.status = 'ERROR'
            connector.save()
            return Response({'success': False, 'message': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=['post'])
    def execute(self, request, pk=None):
        connector = get_object_or_404(Connector, pk=pk, created_by=request.user)
        task = execute_connector_task.delay(connector.id)
        return Response({'success': True, 'message': 'Exécution démarrée', 'task_id': task.id})

    @action(detail=True, methods=['get'])
    def logs(self, request, pk=None):
        connector = get_object_or_404(Connector, pk=pk, created_by=request.user)
        logs = ExecutionLog.objects.filter(connector=connector).order_by('-started_at')[:100]
        serializer = ExecutionLogSerializer(logs, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def duplicate(self, request, pk=None):
        original = get_object_or_404(Connector, pk=pk, created_by=request.user)
        try:
            new_name = request.data.get('name') or f"Copie de {original.name}"
            if len(new_name) > 200:
                new_name = new_name[:200]
            credentials = None
            if original.encrypted_credentials:
                credentials = encryption_service.decrypt(original.encrypted_credentials)
            new_connector = Connector.objects.create(
                name=new_name,
                type=original.type,
                description=original.description,
                config=original.config.copy(),
                schedule_enabled=original.schedule_enabled,
                schedule_cron=original.schedule_cron,
                status='INACTIVE',
                created_by=request.user
            )
            if credentials:
                try:
                    new_connector.encrypted_credentials = encryption_service.encrypt(credentials)
                    new_connector.save()
                except Exception as e:
                    new_connector.delete()
                    return Response({'success': False, 'message': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            serializer = ConnectorSerializer(new_connector, context={'request': request})
            return Response({'success': True, 'message': 'Connecteur dupliqué', 'data': serializer.data}, status=status.HTTP_201_CREATED)
        except Exception as e:
            logger.error(f"Duplication: {e}")
            return Response({'success': False, 'message': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ExecutionLogViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = ExecutionLogSerializer

    def get_queryset(self):
        return ExecutionLog.objects.filter(connector__created_by=self.request.user).select_related('connector')

    @action(detail=True, methods=['get'], url_path='emails/(?P<email_index>[0-9]+)/attachments/(?P<attachment_index>[0-9]+)/download')
    def download_attachment(self, request, pk=None, email_index=None, attachment_index=None):
        """Télécharge une pièce jointe (fichier binaire avec Content-Disposition)."""
        log = self.get_object()
        try:
            ei, ai = int(email_index), int(attachment_index)
        except (ValueError, TypeError):
            return Response({'detail': 'Index invalide'}, status=status.HTTP_400_BAD_REQUEST)
        data = log.fetched_data or []
        if ei < 0 or ei >= len(data):
            return Response({'detail': 'Email introuvable'}, status=status.HTTP_404_NOT_FOUND)
        attachments = (data[ei] or {}).get('attachments') or []
        if ai < 0 or ai >= len(attachments):
            return Response({'detail': 'Pièce jointe introuvable'}, status=status.HTTP_404_NOT_FOUND)
        att = attachments[ai]
        content_b64 = att.get('content_base64')
        if not content_b64:
            return Response({'detail': 'Contenu absent'}, status=status.HTTP_404_NOT_FOUND)
        try:
            raw = base64.b64decode(content_b64)
        except Exception:
            return Response({'detail': 'Contenu invalide'}, status=status.HTTP_400_BAD_REQUEST)
        filename = att.get('filename') or 'attachment'
        # Nom de fichier sûr pour Content-Disposition (conserver l'extension)
        if '.' in filename:
            rest, ext = filename.rsplit('.', 1)
            safe_name = (slugify(rest) or 'attachment') + '.' + (ext[:30] if ext else '')
        else:
            safe_name = slugify(filename) or 'attachment'
        if not safe_name or len(safe_name) > 200:
            safe_name = 'attachment'
        content_type = att.get('content_type') or 'application/octet-stream'
        response = HttpResponse(raw, content_type=content_type)
        response['Content-Disposition'] = f'attachment; filename="{safe_name}"'
        return response


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def test_connection_preview(request):
    """Teste une connexion sans créer le connecteur (type, config, credentials)."""
    try:
        connector_type = request.data.get('type')
        config = request.data.get('config', {})
        credentials_str = request.data.get('credentials', '{}')
        if not connector_type:
            return Response({'success': False, 'message': 'Type requis'}, status=status.HTTP_400_BAD_REQUEST)
        if connector_type != 'EMAIL':
            return Response({'success': False, 'message': 'Seul le type Email est supporté'}, status=status.HTTP_400_BAD_REQUEST)
        credentials = None
        if credentials_str:
            try:
                credentials = json.loads(credentials_str) if isinstance(credentials_str, str) and credentials_str.strip() else credentials_str
            except json.JSONDecodeError:
                return Response({'success': False, 'message': 'Credentials JSON invalide'}, status=status.HTTP_400_BAD_REQUEST)
        credentials_for_connector = json.dumps(credentials) if credentials else None
        connector_instance = ConnectorFactory.create_connector(
            connector_type=connector_type,
            config=config,
            credentials=credentials_for_connector
        )
        result = connector_instance.test_connection()
        if result['success']:
            return Response({
                'success': True,
                'message': 'Connexion réussie',
                'details': result.get('details', {})
            })
        return Response({
            'success': False,
            'message': result.get('error', 'Erreur'),
            'details': result.get('details', {})
        }, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Test preview: {e}")
        return Response({'success': False, 'message': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
