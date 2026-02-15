import { useEffect, useState } from 'react'
import { useLogStore } from '../store/logStore'
import { useConnectorStore } from '../store/connectorStore'
import { CheckCircle, XCircle, Clock, Filter, ChevronDown, ChevronUp, Download } from 'lucide-react'
import * as XLSX from 'xlsx'

export default function Logs() {
  const { logs, fetchLogs, loading } = useLogStore()
  const { connectors, fetchConnectors } = useConnectorStore()
  const [filter, setFilter] = useState('all')
  const [connectorFilter, setConnectorFilter] = useState('all')
  const [expandedLogs, setExpandedLogs] = useState(new Set())

  useEffect(() => {
    fetchLogs()
    fetchConnectors()
  }, [])

  const getStatusConfig = (status) => {
    switch (status) {
      case 'SUCCESS': return { icon: CheckCircle, color: 'text-green-600 bg-green-50', label: 'Succès' }
      case 'ERROR': return { icon: XCircle, color: 'text-red-600 bg-red-50', label: 'Erreur' }
      case 'RUNNING': return { icon: Clock, color: 'text-blue-600 bg-blue-50', label: 'En cours' }
      default: return { icon: Clock, color: 'text-gray-600 bg-gray-50', label: status }
    }
  }

  const filteredLogs = logs.filter((log) => {
    if (filter !== 'all' && log.status !== filter) return false
    if (connectorFilter !== 'all' && log.connector !== parseInt(connectorFilter)) return false
    return true
  })

  const toggleLogExpansion = (logId) => {
    setExpandedLogs((prev) => {
      const next = new Set(prev)
      if (next.has(logId)) next.delete(logId)
      else next.add(logId)
      return next
    })
  }

  const exportToCSV = (data, filename) => {
    if (!data?.length) return
    const columns = [...new Set(data.flatMap(row => Object.keys(row)))]
    const csv = [columns.map(h => `"${String(h).replace(/"/g, '""')}"`).join(','), ...data.map(row => columns.map(h => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${filename || 'export'}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const exportToJSON = (data, filename) => {
    if (!data?.length) return
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${filename || 'export'}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const handleExport = (log, format) => {
    const data = log.fetched_data
    if (!Array.isArray(data) || data.length === 0) return
    const name = log.connector_name || `connector-${log.connector}`
    const date = new Date(log.started_at).toISOString().split('T')[0]
    const filename = `${name}_${date}_${log.id}`
    if (format === 'csv') exportToCSV(data, filename)
    else if (format === 'json') exportToJSON(data, filename)
  }

  if (loading && logs.length === 0) {
    return <div className="flex items-center justify-center h-64"><div className="text-gray-500">Chargement...</div></div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Logs d'exécution</h1>
        <p className="mt-2 text-gray-600">Historique des exécutions des connecteurs Email</p>
      </div>
      <div className="bg-white rounded-lg shadow p-4 flex items-center space-x-4">
        <Filter className="w-5 h-5 text-gray-500" />
        <div className="flex items-center space-x-2">
          <label className="text-sm font-medium text-gray-700">Statut:</label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500">
            <option value="all">Tous</option>
            <option value="SUCCESS">Succès</option>
            <option value="ERROR">Erreur</option>
            <option value="RUNNING">En cours</option>
          </select>
        </div>
        <div className="flex items-center space-x-2">
          <label className="text-sm font-medium text-gray-700">Connecteur:</label>
          <select value={connectorFilter} onChange={(e) => setConnectorFilter(e.target.value)} className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500">
            <option value="all">Tous</option>
            {connectors?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="bg-white rounded-lg shadow overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-gray-500">Aucun log disponible</div>
        ) : (
          <div className="divide-y divide-gray-200">
            {filteredLogs.map((log) => {
              const statusConfig = getStatusConfig(log.status)
              const StatusIcon = statusConfig.icon
              return (
                <div key={log.id} className="p-6 hover:bg-gray-50">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-4 flex-1">
                      <div className={`p-2 rounded-lg ${statusConfig.color}`}><StatusIcon className="w-5 h-5" /></div>
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-2">
                          <h3 className="font-semibold text-gray-900">{log.connector_name || `Connecteur #${log.connector}`}</h3>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusConfig.color}`}>{statusConfig.label}</span>
                        </div>
                        <div className="text-sm text-gray-600 space-y-1">
                          <p>Début: {new Date(log.started_at).toLocaleString('fr-FR')}</p>
                          {log.completed_at && <p>Fin: {new Date(log.completed_at).toLocaleString('fr-FR')}</p>}
                          {log.duration_seconds != null && <p>Durée: {log.duration_seconds.toFixed(2)} s</p>}
                          {log.records_count != null && <p>Enregistrements: {log.records_count}</p>}
                          {log.error_message && (
                            <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                              <p className="text-red-800 text-sm font-medium">Erreur:</p>
                              <p className="text-red-700 text-sm mt-1">{log.error_message}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  {log.status === 'SUCCESS' && log.fetched_data && Array.isArray(log.fetched_data) && log.fetched_data.length > 0 && (
                    <div className="mt-4 border-t pt-4">
                      <button onClick={() => toggleLogExpansion(log.id)} className="flex items-center space-x-2 text-sm font-medium text-primary-600 hover:text-primary-700">
                        {expandedLogs.has(log.id) ? <><ChevronUp className="w-4 h-4" /><span>Masquer les données ({log.fetched_data.length})</span></> : <><ChevronDown className="w-4 h-4" /><span>Afficher les données ({log.fetched_data.length})</span></>}
                      </button>
                      {expandedLogs.has(log.id) && (
                        <div className="mt-4 bg-gray-50 rounded-lg p-4 max-h-96 overflow-auto">
                          <div className="mb-2 flex justify-end space-x-2">
                            <button onClick={() => handleExport(log, 'csv')} className="px-3 py-1.5 text-xs bg-green-600 text-white rounded hover:bg-green-700">CSV</button>
                            <button onClick={() => handleExport(log, 'json')} className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700">JSON</button>
                          </div>
                          <table className="min-w-full divide-y divide-gray-200 text-xs">
                            <thead className="bg-gray-100">
                              <tr>
                                {Object.keys(log.fetched_data[0] || {}).map((key) => (
                                  <th key={key} className="px-3 py-2 text-left font-semibold text-gray-700">{key}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                              {log.fetched_data.slice(0, 100).map((row, idx) => (
                                <tr key={idx} className="hover:bg-gray-50">
                                  {Object.values(row).map((value, i) => (
                                    <td key={i} className="px-3 py-2 text-gray-600">{typeof value === 'object' ? JSON.stringify(value) : String(value)}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {log.fetched_data.length > 100 && <p className="mt-2 text-xs text-gray-500 text-center">100 premiers sur {log.fetched_data.length}</p>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
