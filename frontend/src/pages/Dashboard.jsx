import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useConnectorStore } from '../store/connectorStore'
import { useLogStore } from '../store/logStore'
import {
  Activity, CheckCircle, XCircle, Clock, ArrowRight, TrendingUp, TrendingDown,
  AlertTriangle, Zap, Database, RefreshCw, Plus, ExternalLink, Calendar
} from 'lucide-react'
import { LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6']

export default function Dashboard() {
  const { connectors, fetchConnectors, loading } = useConnectorStore()
  const { logs, fetchLogs } = useLogStore()
  const [timeFilter, setTimeFilter] = useState('7d')
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [lastRefresh, setLastRefresh] = useState(new Date())

  useEffect(() => {
    fetchConnectors()
    fetchLogs()
    setLastRefresh(new Date())
  }, [])

  useEffect(() => {
    if (!autoRefresh) return
    const interval = setInterval(() => {
      fetchConnectors()
      fetchLogs()
      setLastRefresh(new Date())
    }, 30000)
    return () => clearInterval(interval)
  }, [autoRefresh, fetchConnectors, fetchLogs])

  const filteredLogs = useMemo(() => {
    const now = new Date()
    let startDate = new Date()
    switch (timeFilter) {
      case 'today': startDate.setHours(0, 0, 0, 0); break
      case '7d': startDate.setDate(now.getDate() - 7); break
      case '30d': startDate.setDate(now.getDate() - 30); break
      case 'all': return logs
      default: startDate.setDate(now.getDate() - 7)
    }
    return logs.filter(log => new Date(log.started_at) >= startDate)
  }, [logs, timeFilter])

  const stats = useMemo(() => {
    const total = connectors.length
    const active = connectors.filter((c) => c.status === 'ACTIVE').length
    const inactive = connectors.filter((c) => c.status === 'INACTIVE').length
    const error = connectors.filter((c) => c.status === 'ERROR').length
    const successLogs = filteredLogs.filter(l => l.status === 'SUCCESS')
    const totalExecutions = filteredLogs.length
    const successRate = totalExecutions > 0 ? (successLogs.length / totalExecutions * 100).toFixed(1) : 0
    const totalRecords = filteredLogs.reduce((sum, log) => sum + (log.records_count || 0), 0)
    const logsWithDuration = filteredLogs.filter(l => l.duration_seconds != null)
    const avgDuration = logsWithDuration.length > 0
      ? (logsWithDuration.reduce((sum, log) => sum + (log.duration_seconds || 0), 0) / logsWithDuration.length).toFixed(1)
      : 0
    const scheduled = connectors.filter(c => c.schedule_enabled).length
    return {
      total, active, inactive, error,
      successRate: parseFloat(successRate),
      totalRecords,
      avgDuration: parseFloat(avgDuration),
      totalExecutions,
      scheduled,
      successLogs: successLogs.length,
      errorLogs: filteredLogs.filter(l => l.status === 'ERROR').length
    }
  }, [connectors, filteredLogs])

  const activityChartData = useMemo(() => {
    const days = timeFilter === 'today' ? 1 : timeFilter === '7d' ? 7 : timeFilter === '30d' ? 30 : 30
    const data = []
    const now = new Date()
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now)
      date.setDate(date.getDate() - i)
      date.setHours(0, 0, 0, 0)
      const dayLogs = filteredLogs.filter(log => {
        const logDate = new Date(log.started_at)
        logDate.setHours(0, 0, 0, 0)
        return logDate.getTime() === date.getTime()
      })
      data.push({
        date: date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
        success: dayLogs.filter(l => l.status === 'SUCCESS').length,
        error: dayLogs.filter(l => l.status === 'ERROR').length,
        total: dayLogs.length
      })
    }
    return data
  }, [filteredLogs, timeFilter])

  const typeDistribution = useMemo(() => {
    const typeCount = {}
    connectors.forEach(connector => {
      typeCount[connector.type] = (typeCount[connector.type] || 0) + 1
    })
    return Object.entries(typeCount).map(([name, value]) => ({
      name: name.replace(/_/g, ' '),
      value
    }))
  }, [connectors])

  const topConnectorsByVolume = useMemo(() => {
    const connectorVolumes = {}
    filteredLogs.forEach(log => {
      const id = log.connector ?? log.connector_id
      if (id != null && log.records_count) {
        connectorVolumes[id] = (connectorVolumes[id] || 0) + log.records_count
      }
    })
    return Object.entries(connectorVolumes)
      .map(([id, volume]) => ({
        id: parseInt(id),
        name: connectors.find(c => c.id === parseInt(id))?.name || 'Inconnu',
        volume
      }))
      .sort((a, b) => b.volume - a.volume)
      .slice(0, 5)
  }, [filteredLogs, connectors])

  const connectorsNeedingAttention = useMemo(() => {
    return connectors
      .filter(c => {
        if (c.status === 'ERROR') return true
        const recentErrors = filteredLogs.filter(
          log => (log.connector ?? log.connector_id) === c.id && log.status === 'ERROR' &&
            new Date(log.started_at) >= new Date(Date.now() - 24 * 60 * 60 * 1000)
        )
        return recentErrors.length > 0
      })
      .slice(0, 5)
  }, [connectors, filteredLogs])

  const recentActivity = useMemo(() => {
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000)
    return filteredLogs
      .filter(log => new Date(log.started_at) >= last24h)
      .sort((a, b) => new Date(b.started_at) - new Date(a.started_at))
      .slice(0, 10)
  }, [filteredLogs])

  const getStatusColor = (status) => {
    switch (status) {
      case 'SUCCESS': return 'text-green-600 bg-green-50'
      case 'ERROR': return 'text-red-600 bg-red-50'
      case 'RUNNING': return 'text-blue-600 bg-blue-50'
      default: return 'text-gray-600 bg-gray-50'
    }
  }

  const handleRefresh = () => {
    fetchConnectors()
    fetchLogs()
    setLastRefresh(new Date())
  }

  if (loading && connectors.length === 0) {
    return <div className="flex items-center justify-center h-64"><div className="text-gray-500">Chargement...</div></div>
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-2 text-gray-600">Vue d'ensemble de vos connecteurs Email</p>
        </div>
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 bg-white rounded-lg border border-gray-300 p-1">
            <Calendar className="w-4 h-4 text-gray-500 ml-2" />
            <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)} className="text-sm border-0 focus:ring-0 bg-transparent">
              <option value="today">Aujourd'hui</option>
              <option value="7d">7 derniers jours</option>
              <option value="30d">30 derniers jours</option>
              <option value="all">Tout</option>
            </select>
          </div>
          <button onClick={() => setAutoRefresh(!autoRefresh)} className={`px-3 py-2 text-sm rounded-lg border ${autoRefresh ? 'bg-primary-50 border-primary-300 text-primary-700' : 'bg-white border-gray-300 text-gray-700'}`}>
            <RefreshCw className={`w-4 h-4 ${autoRefresh ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={handleRefresh} className="px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Actualiser</button>
          <Link to="/connector/new" className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 flex items-center space-x-2">
            <Plus className="w-4 h-4" />
            <span>Nouveau connecteur</span>
          </Link>
        </div>
      </div>
      <div className="text-xs text-gray-500">Dernière actualisation : {lastRefresh.toLocaleTimeString('fr-FR')}</div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total connecteurs</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{stats.total}</p>
              <p className="text-xs text-gray-500 mt-1">{stats.scheduled} planifié(s)</p>
            </div>
            <Activity className="w-8 h-8 text-primary-600" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Taux de succès</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{stats.successRate}%</p>
              <p className="text-xs text-gray-500 mt-1">{stats.successLogs} succès / {stats.totalExecutions} exécutions</p>
            </div>
            <CheckCircle className="w-8 h-8 text-green-600" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total enregistrements</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{stats.totalRecords.toLocaleString()}</p>
            </div>
            <Database className="w-8 h-8 text-blue-600" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Temps moyen</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{stats.avgDuration}s</p>
            </div>
            <Zap className="w-8 h-8 text-purple-600" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Activité par jour</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={activityChartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="success" stroke="#10B981" name="Succès" strokeWidth={2} />
              <Line type="monotone" dataKey="error" stroke="#EF4444" name="Erreurs" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Connecteurs</h2>
          {typeDistribution.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={typeDistribution} cx="50%" cy="50%" labelLine={false} label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`} outerRadius={80} fill="#8884d8" dataKey="value">
                  {typeDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-gray-500 text-center py-8">Aucun connecteur</p>
          )}
        </div>
      </div>

      {connectorsNeedingAttention.length > 0 && (
        <div className="bg-white rounded-lg shadow">
          <div className="px-6 py-4 border-b flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-orange-600" />
              <h2 className="text-lg font-semibold text-gray-900">Connecteurs en erreur</h2>
            </div>
            <Link to="/marketplace" className="text-sm text-primary-600 hover:text-primary-700 flex items-center space-x-1">
              <span>Voir tous</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {connectorsNeedingAttention.map((connector) => (
              <Link key={connector.id} to={`/connector/${connector.id}`} className="p-4 border-2 border-orange-200 rounded-lg hover:bg-orange-50">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-900">{connector.name}</h3>
                    <p className="text-sm text-gray-500 mt-1">Email</p>
                    {connector.status === 'ERROR' && (
                      <span className="inline-block mt-2 px-2 py-1 text-xs bg-red-100 text-red-800 rounded">Erreur</span>
                    )}
                  </div>
                  <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 ml-2" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Activité récente (24h)</h2>
          <Link to="/logs" className="text-sm text-primary-600 hover:text-primary-700 flex items-center space-x-1">
            <span>Voir tous les logs</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="p-6">
          {recentActivity.length === 0 ? (
            <p className="text-gray-500 text-center py-8">Aucune activité récente</p>
          ) : (
            <div className="space-y-4">
              {recentActivity.map((log) => (
                <div key={log.id} className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50">
                  <div className="flex items-center space-x-4 flex-1">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(log.status)}`}>
                      {log.status_display || log.status}
                    </span>
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{log.connector_name}</p>
                      <p className="text-sm text-gray-500">
                        {new Date(log.started_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        {log.duration_seconds && ` • ${log.duration_seconds.toFixed(1)}s`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-4">
                    {log.records_count != null && <span className="text-sm text-gray-600">{log.records_count} enregistrement(s)</span>}
                    <Link to={`/connector/${log.connector ?? log.connector_id}`} className="text-primary-600 hover:text-primary-700">
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
