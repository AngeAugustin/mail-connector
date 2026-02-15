from django.contrib import admin
from .models import Connector, ExecutionLog


@admin.register(Connector)
class ConnectorAdmin(admin.ModelAdmin):
    list_display = ['name', 'type', 'status', 'schedule_enabled', 'created_at', 'last_execution']
    list_filter = ['type', 'status', 'schedule_enabled', 'created_at']
    search_fields = ['name', 'description']
    readonly_fields = ['created_at', 'updated_at', 'last_execution']


@admin.register(ExecutionLog)
class ExecutionLogAdmin(admin.ModelAdmin):
    list_display = ['connector', 'status', 'started_at', 'completed_at', 'duration_seconds', 'records_count']
    list_filter = ['status', 'started_at']
    search_fields = ['connector__name', 'error_message']
    readonly_fields = ['started_at', 'completed_at', 'duration_seconds']
