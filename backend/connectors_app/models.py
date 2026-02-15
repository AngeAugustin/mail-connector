from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone


class Connector(models.Model):
    """Modèle représentant un connecteur Email configuré"""
    
    CONNECTOR_TYPES = [
        ('EMAIL', 'Email'),
    ]
    
    STATUS_CHOICES = [
        ('ACTIVE', 'Actif'),
        ('INACTIVE', 'Inactif'),
        ('ERROR', 'Erreur'),
    ]
    
    name = models.CharField(max_length=200, verbose_name="Nom")
    type = models.CharField(max_length=50, choices=CONNECTOR_TYPES, verbose_name="Type")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='INACTIVE', verbose_name="Statut")
    description = models.TextField(blank=True, null=True, verbose_name="Description")
    config = models.JSONField(default=dict, verbose_name="Configuration")
    encrypted_credentials = models.TextField(blank=True, null=True, verbose_name="Credentials chiffrés")
    schedule_enabled = models.BooleanField(default=False, verbose_name="Planification activée")
    schedule_cron = models.CharField(max_length=100, blank=True, null=True, verbose_name="Expression Cron")
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='created_connectors')
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Créé le")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Modifié le")
    last_execution = models.DateTimeField(null=True, blank=True, verbose_name="Dernière exécution")
    
    class Meta:
        verbose_name = "Connecteur"
        verbose_name_plural = "Connecteurs"
        ordering = ['-created_at']
    
    def __str__(self):
        return f"{self.name} ({self.get_type_display()})"


class ExecutionLog(models.Model):
    """Logs d'exécution des connecteurs"""
    
    STATUS_CHOICES = [
        ('SUCCESS', 'Succès'),
        ('ERROR', 'Erreur'),
        ('RUNNING', 'En cours'),
    ]
    
    connector = models.ForeignKey(Connector, on_delete=models.CASCADE, related_name='execution_logs')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, verbose_name="Statut")
    started_at = models.DateTimeField(auto_now_add=True, verbose_name="Début")
    completed_at = models.DateTimeField(null=True, blank=True, verbose_name="Fin")
    duration_seconds = models.FloatField(null=True, blank=True, verbose_name="Durée (secondes)")
    records_count = models.IntegerField(null=True, blank=True, verbose_name="Nombre d'enregistrements")
    error_message = models.TextField(blank=True, null=True, verbose_name="Message d'erreur")
    execution_details = models.JSONField(default=dict, verbose_name="Détails d'exécution")
    fetched_data = models.JSONField(default=list, blank=True, null=True, verbose_name="Données récupérées")
    
    class Meta:
        verbose_name = "Log d'exécution"
        verbose_name_plural = "Logs d'exécution"
        ordering = ['-started_at']
    
    def __str__(self):
        return f"{self.connector.name} - {self.get_status_display()} - {self.started_at}"
    
    def complete(self, status='SUCCESS', records_count=None, error_message=None, details=None, fetched_data=None):
        self.status = status
        self.completed_at = timezone.now()
        self.duration_seconds = (self.completed_at - self.started_at).total_seconds()
        if records_count is not None:
            self.records_count = records_count
        if error_message:
            self.error_message = error_message
        if details:
            self.execution_details = details
        if fetched_data is not None:
            self.fetched_data = fetched_data[:1000] if isinstance(fetched_data, list) and len(fetched_data) > 1000 else (fetched_data if isinstance(fetched_data, list) else [fetched_data] if fetched_data else [])
        else:
            self.fetched_data = []
        self.save(update_fields=['status', 'completed_at', 'duration_seconds', 'records_count', 'error_message', 'execution_details', 'fetched_data'])
