# Generated for Mail Connector

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='Connector',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=200, verbose_name='Nom')),
                ('type', models.CharField(choices=[('EMAIL', 'Email')], max_length=50, verbose_name='Type')),
                ('status', models.CharField(choices=[('ACTIVE', 'Actif'), ('INACTIVE', 'Inactif'), ('ERROR', 'Erreur')], default='INACTIVE', max_length=20, verbose_name='Statut')),
                ('description', models.TextField(blank=True, null=True, verbose_name='Description')),
                ('config', models.JSONField(default=dict, verbose_name='Configuration')),
                ('encrypted_credentials', models.TextField(blank=True, null=True, verbose_name='Credentials chiffrés')),
                ('schedule_enabled', models.BooleanField(default=False, verbose_name='Planification activée')),
                ('schedule_cron', models.CharField(blank=True, max_length=100, null=True, verbose_name='Expression Cron')),
                ('created_at', models.DateTimeField(auto_now_add=True, verbose_name='Créé le')),
                ('updated_at', models.DateTimeField(auto_now=True, verbose_name='Modifié le')),
                ('last_execution', models.DateTimeField(blank=True, null=True, verbose_name='Dernière exécution')),
                ('created_by', models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='created_connectors', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': 'Connecteur',
                'verbose_name_plural': 'Connecteurs',
                'ordering': ['-created_at'],
            },
        ),
        migrations.CreateModel(
            name='ExecutionLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('status', models.CharField(choices=[('SUCCESS', 'Succès'), ('ERROR', 'Erreur'), ('RUNNING', 'En cours')], max_length=20, verbose_name='Statut')),
                ('started_at', models.DateTimeField(auto_now_add=True, verbose_name='Début')),
                ('completed_at', models.DateTimeField(blank=True, null=True, verbose_name='Fin')),
                ('duration_seconds', models.FloatField(blank=True, null=True, verbose_name='Durée (secondes)')),
                ('records_count', models.IntegerField(blank=True, null=True, verbose_name="Nombre d'enregistrements")),
                ('error_message', models.TextField(blank=True, null=True, verbose_name="Message d'erreur")),
                ('execution_details', models.JSONField(default=dict, verbose_name="Détails d'exécution")),
                ('fetched_data', models.JSONField(blank=True, default=list, null=True, verbose_name='Données récupérées')),
                ('connector', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='execution_logs', to='connectors_app.connector')),
            ],
            options={
                'verbose_name': "Log d'exécution",
                'verbose_name_plural': "Logs d'exécution",
                'ordering': ['-started_at'],
            },
        ),
    ]
