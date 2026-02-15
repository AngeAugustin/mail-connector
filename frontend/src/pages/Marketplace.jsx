import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useConnectorStore } from '../store/connectorStore'
import {
  CheckCircle, XCircle, Clock, Play, Trash2, Edit2, Mail, Copy,
  Settings, X, Loader2
} from 'lucide-react'

const connectorTypes = {
  EMAIL: { icon: Mail, name: 'Email', color: 'bg-yellow-100 text-yellow-700' },
}

const statusConfig = {
  ACTIVE: { icon: CheckCircle, color: 'text-green-600' },
  INACTIVE: { icon: Clock, color: 'text-gray-600' },
  ERROR: { icon: XCircle, color: 'text-red-600' },
}

export default function Marketplace() {
  const { connectors, fetchConnectors, testConnection, executeConnector, deleteConnector, updateConnector, duplicateConnector, loading } = useConnectorStore()
  const [testingId, setTestingId] = useState(null)
  const [executingId, setExecutingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [renamingId, setRenamingId] = useState(null)
  const [duplicatingId, setDuplicatingId] = useState(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null)
  const [showRenameModal, setShowRenameModal] = useState(null)
  const [showDuplicateModal, setShowDuplicateModal] = useState(null)
  const [showTestResult, setShowTestResult] = useState(null)
  const [newName, setNewName] = useState('')

  useEffect(() => {
    fetchConnectors()
  }, [])

  const handleTest = async (id) => {
    setTestingId(id)
    const result = await testConnection(id)
    setTestingId(null)
    const connector = connectors.find(c => c.id === id)
    setShowTestResult({ id, name: connector?.name || 'Connecteur', result })
  }

  const handleExecute = async (id) => {
    setExecutingId(id)
    await executeConnector(id)
    setExecutingId(null)
  }

  const handleDeleteClick = (id, name) => setShowDeleteConfirm({ id, name })

  const handleDeleteConfirm = async () => {
    if (!showDeleteConfirm) return
    const { id } = showDeleteConfirm
    setDeletingId(id)
    setShowDeleteConfirm(null)
    const result = await deleteConnector(id)
    if (!result.success) alert(`Erreur: ${result.error?.message || result.error}`)
    setDeletingId(null)
    fetchConnectors()
  }

  const handleRenameClick = (id, currentName) => {
    setShowRenameModal({ id, currentName })
    setNewName(currentName)
  }

  const handleRenameConfirm = async () => {
    if (!showRenameModal || !newName.trim()) return
    const { id } = showRenameModal
    setRenamingId(id)
    const connector = connectors.find(c => c.id === id)
    if (!connector) { setRenamingId(null); return }
    const result = await updateConnector(id, {
      name: newName.trim(),
      type: connector.type,
      description: connector.description,
      config: connector.config,
      schedule_enabled: connector.schedule_enabled,
      schedule_cron: connector.schedule_cron,
    })
    if (result.success) { setShowRenameModal(null); setNewName(''); fetchConnectors() }
    else alert(`Erreur: ${result.error?.message || result.error}`)
    setRenamingId(null)
  }

  const handleDuplicateClick = (id, currentName) => {
    setShowDuplicateModal({ id, currentName })
    setNewName(`Copie de ${currentName}`)
  }

  const handleDuplicateConfirm = async () => {
    if (!showDuplicateModal || !newName.trim()) return
    const { id } = showDuplicateModal
    setDuplicatingId(id)
    const result = await duplicateConnector(id, newName.trim())
    if (result.success) { setShowDuplicateModal(null); setNewName(''); fetchConnectors() }
    else alert(`Erreur: ${result.error?.message || result.error}`)
    setDuplicatingId(null)
  }

  if (loading && connectors.length === 0) {
    return <div className="flex items-center justify-center h-64"><div className="text-gray-500">Chargement...</div></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Marketplace</h1>
          <p className="mt-2 text-gray-600">Vos connecteurs Email</p>
        </div>
        <Link to="/connector/new" className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700">
          Nouveau Connecteur
        </Link>
      </div>

      {!connectors || connectors.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-500 mb-4">Aucun connecteur configuré</p>
          <Link to="/connector/new" className="inline-block px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700">
            Créer un connecteur
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {connectors.map((connector, index) => {
            const typeConfig = connectorTypes[connector.type] || connectorTypes.EMAIL
            const TypeIcon = typeConfig.icon
            const status = statusConfig[connector.status] || statusConfig.INACTIVE
            const StatusIcon = status.icon
            return (
              <div key={connector.id || `c-${index}`} className="bg-white rounded-lg shadow hover:shadow-lg transition-shadow">
                <div className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${typeConfig.color}`}>
                        <TypeIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900">{connector.name}</h3>
                        <p className="text-sm text-gray-500">{typeConfig.name}</p>
                      </div>
                    </div>
                    <StatusIcon className={`w-5 h-5 ${status.color}`} />
                  </div>
                  {connector.description && (
                    <p className="text-sm text-gray-600 mb-4 line-clamp-2">{connector.description}</p>
                  )}
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-4">
                    <span>Créé le {new Date(connector.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    {connector.last_execution && (
                      <span>Dernière exécution: {new Date(connector.last_execution).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
                    )}
                  </div>
                  <div className="flex items-center space-x-2 flex-wrap">
                    <button onClick={() => handleTest(connector.id)} disabled={testingId === connector.id || deletingId === connector.id} className="px-3 py-2 text-sm font-medium text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 disabled:opacity-50" title="Tester">
                      {testingId === connector.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                    </button>
                    <button onClick={() => handleExecute(connector.id)} disabled={executingId === connector.id || deletingId === connector.id} className="px-3 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50" title="Exécuter">
                      {executingId === connector.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button onClick={() => handleDuplicateClick(connector.id, connector.name)} disabled={duplicatingId === connector.id || deletingId === connector.id} className="px-3 py-2 text-sm font-medium text-green-600 bg-green-50 rounded-lg hover:bg-green-100 disabled:opacity-50" title="Dupliquer">
                      <Copy className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleRenameClick(connector.id, connector.name)} disabled={renamingId === connector.id || deletingId === connector.id} className="px-3 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 disabled:opacity-50" title="Renommer">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <Link to={`/connector/${connector.id}`} className="px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">
                      <Settings className="w-4 h-4" />
                    </Link>
                    <button onClick={() => handleDeleteClick(connector.id, connector.name)} disabled={deletingId === connector.id || renamingId === connector.id || testingId === connector.id || executingId === connector.id} className="px-3 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 disabled:opacity-50" title="Supprimer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showRenameModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Renommer le connecteur</h3>
            <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 mb-4" placeholder="Nom" autoFocus />
            <div className="flex justify-end space-x-3">
              <button onClick={() => { setShowRenameModal(null); setNewName('') }} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Annuler</button>
              <button onClick={handleRenameConfirm} disabled={renamingId === showRenameModal.id || !newName.trim()} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50">{renamingId === showRenameModal.id ? '...' : 'Renommer'}</button>
            </div>
          </div>
        </div>
      )}

      {showDuplicateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Dupliquer le connecteur</h3>
            <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 mb-4" placeholder="Nom du nouveau connecteur" autoFocus />
            <div className="flex justify-end space-x-3">
              <button onClick={() => { setShowDuplicateModal(null); setNewName('') }} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Annuler</button>
              <button onClick={handleDuplicateConfirm} disabled={duplicatingId === showDuplicateModal.id || !newName.trim()} className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50">{duplicatingId === showDuplicateModal.id ? '...' : 'Dupliquer'}</button>
            </div>
          </div>
        </div>
      )}

      {showTestResult && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Test - {showTestResult.name}</h3>
              <button onClick={() => setShowTestResult(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <div className={`p-4 rounded-lg ${showTestResult.result?.success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
              {showTestResult.result?.success ? <CheckCircle className="w-5 h-5 inline mr-2" /> : <XCircle className="w-5 h-5 inline mr-2" />}
              {showTestResult.result?.message || (showTestResult.result?.success ? 'Connexion réussie' : 'Erreur')}
            </div>
            {showTestResult.result?.details && Object.keys(showTestResult.result.details).length > 0 && (
              <div className="mt-4 bg-gray-50 rounded-lg p-3 text-sm">
                {Object.entries(showTestResult.result.details).map(([k, v]) => (
                  <div key={k}><span className="font-medium">{k}:</span> {String(v)}</div>
                ))}
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <button onClick={() => setShowTestResult(null)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Fermer</button>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Confirmer la suppression</h3>
            <p className="text-gray-600 mb-6">Supprimer définitivement &quot;{showDeleteConfirm.name}&quot; ? Les logs associés seront aussi supprimés.</p>
            <div className="flex justify-end space-x-3">
              <button onClick={() => setShowDeleteConfirm(null)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Annuler</button>
              <button onClick={handleDeleteConfirm} disabled={deletingId === showDeleteConfirm.id} className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50">Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
