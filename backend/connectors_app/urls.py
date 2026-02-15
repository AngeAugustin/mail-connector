from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ConnectorViewSet, ExecutionLogViewSet, test_connection_preview

router = DefaultRouter()
router.register(r'connectors', ConnectorViewSet, basename='connector')
router.register(r'logs', ExecutionLogViewSet, basename='log')

urlpatterns = [
    path('connectors/test-preview/', test_connection_preview, name='test-connection-preview'),
    path('', include(router.urls)),
]
