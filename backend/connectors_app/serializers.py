from rest_framework import serializers
from django.urls import reverse
from .models import Connector, ExecutionLog
from .services.encryption import encryption_service


class ConnectorSerializer(serializers.ModelSerializer):
    type_display = serializers.CharField(source='get_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    credentials = serializers.CharField(write_only=True, required=False, allow_blank=True)
    
    class Meta:
        model = Connector
        fields = [
            'id', 'name', 'type', 'type_display', 'status', 'status_display',
            'description', 'config', 'credentials', 'schedule_enabled', 'schedule_cron',
            'created_at', 'updated_at', 'last_execution', 'created_by'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'last_execution', 'created_by']
    
    def create(self, validated_data):
        validated_data['created_by'] = self.context['request'].user
        credentials = validated_data.pop('credentials', None)
        connector = Connector.objects.create(**validated_data)
        if credentials:
            try:
                connector.encrypted_credentials = encryption_service.encrypt(credentials)
                connector.save()
            except Exception as e:
                raise serializers.ValidationError(f"Chiffrement: {str(e)}")
        return connector
    
    def update(self, instance, validated_data):
        credentials = validated_data.pop('credentials', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if credentials is not None and credentials.strip():
            try:
                instance.encrypted_credentials = encryption_service.encrypt(credentials)
            except Exception as e:
                raise serializers.ValidationError(f"Chiffrement: {str(e)}")
        instance.save()
        return instance


class ConnectorCreateSerializer(serializers.ModelSerializer):
    credentials = serializers.CharField(write_only=True, required=False, allow_blank=True)
    
    class Meta:
        model = Connector
        fields = ['name', 'type', 'description', 'config', 'credentials', 'schedule_enabled', 'schedule_cron']
    
    def create(self, validated_data):
        validated_data['created_by'] = self.context['request'].user
        credentials = validated_data.pop('credentials', None)
        connector = Connector.objects.create(**validated_data)
        if credentials:
            try:
                connector.encrypted_credentials = encryption_service.encrypt(credentials)
                connector.save()
            except Exception as e:
                raise serializers.ValidationError(f"Chiffrement: {str(e)}")
        return connector


class ExecutionLogSerializer(serializers.ModelSerializer):
    connector_name = serializers.CharField(source='connector.name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = ExecutionLog
        fields = [
            'id', 'connector', 'connector_name', 'status', 'status_display',
            'started_at', 'completed_at', 'duration_seconds',
            'records_count', 'error_message', 'execution_details', 'fetched_data'
        ]
        read_only_fields = ['id', 'started_at', 'completed_at', 'duration_seconds']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        fetched = data.get('fetched_data') or []
        if request and isinstance(fetched, list):
            api_base = request.build_absolute_uri('/api/').rstrip('/')
            for email_idx, email_item in enumerate(fetched):
                if not isinstance(email_item, dict):
                    continue
                attachments = email_item.get('attachments') or []
                for att_idx, att in enumerate(attachments):
                    if isinstance(att, dict):
                        path = reverse(
                            'log-download-attachment',
                            kwargs={
                                'pk': instance.pk,
                                'email_index': email_idx,
                                'attachment_index': att_idx,
                            },
                        )
                        # Ordre des champs : filename, content_type, content_base64, download_url, size
                        attachments[att_idx] = {
                            'filename': att.get('filename'),
                            'content_type': att.get('content_type'),
                            'content_base64': att.get('content_base64'),
                            'download_url': api_base + path,
                            'size': att.get('size'),
                        }
                email_item = dict(email_item)
                email_item['attachments'] = attachments
                fetched[email_idx] = email_item
            data['fetched_data'] = fetched
        return data
