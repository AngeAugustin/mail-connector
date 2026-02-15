import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useConnectorStore } from '../store/connectorStore'
import { connectorService } from '../services/api'
import { Mail, CheckCircle, XCircle, ArrowRight, ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react'

const connectorTypes = [
  { value: 'EMAIL', label: 'Email', icon: Mail, description: 'Récupération d\'emails via IMAP' },
]

const scheduleOptions = [
  { value: '*/15 * * * *', label: 'Toutes les 15 minutes' },
  { value: '*/30 * * * *', label: 'Toutes les 30 minutes' },
  { value: '0 * * * *', label: 'Toutes les heures' },
  { value: '0 */6 * * *', label: 'Toutes les 6 heures' },
  { value: '0 0 * * *', label: 'Tous les jours à minuit' },
  { value: '0 9 * * *', label: 'Tous les jours à 9h' },
  { value: '0 9 * * 1-5', label: 'Du lundi au vendredi à 9h' },
  { value: 'custom', label: 'Personnalisé' },
]

// Critères de recherche IMAP (sélectionnables)
const searchCriteriaOptions = [
  { value: 'ALL', label: 'Tous les messages (ALL)' },
  { value: 'UNSEEN', label: 'Non lus (UNSEEN)' },
  { value: 'RECENT', label: 'Récents (RECENT)' },
  { value: 'FROM', label: 'Depuis un expéditeur (FROM)' },
  { value: 'TO', label: 'À un destinataire (TO)' },
  { value: 'SUBJECT', label: 'Sujet contient (SUBJECT)' },
  { value: 'HAS_ATTACHMENT', label: 'Contient pièces jointes' },
  { value: 'CUSTOM', label: 'Expression personnalisée (saisie libre)' },
]

// Boîtes aux lettres courantes (noms IMAP)
const mailboxOptions = [
  { value: 'INBOX', label: 'Boîte de réception' },
  { value: 'Sent', label: 'Envoyés' },
  { value: 'Drafts', label: 'Brouillons' },
  { value: 'Spam', label: 'Spams' },
  { value: 'Junk', label: 'Courrier indésirable (Junk)' },
  { value: 'Trash', label: 'Corbeille' },
  { value: 'CUSTOM', label: 'Autre (saisie libre)' },
]

export default function ConnectorWizard() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = !!id
  const { selectedConnector, fetchConnector, createConnector, updateConnector, testConnection, loading } = useConnectorStore()

  const [step, setStep] = useState(1)
  const [formData, setFormData] = useState({
    name: '',
    type: 'EMAIL',
    description: '',
    config: {
      host: '',
      port: '993',
      mailbox: 'INBOX',
      search_criteria: 'ALL',
      search_criteria_list: [{ type: 'ALL', value: '' }],
      limit: '10',
    },
    credentials: '',
    schedule_enabled: false,
    schedule_cron: '',
  })
  const [scheduleType, setScheduleType] = useState('predefined')
  const [testResult, setTestResult] = useState(null)
  const [testing, setTesting] = useState(false)

  // Parse search_criteria string into list of { type, value } (multi-criteria)
  const parseSearchCriteria = (config) => {
    const sc = (config?.search_criteria || 'ALL').trim()
    if (!sc) return { search_criteria_list: [{ type: 'ALL', value: '' }] }
    let s = sc
    const list = []
    while (s.length) {
      const m1 = s.match(/^(ALL|UNSEEN|RECENT)\s*/i)
      if (m1) {
        list.push({ type: m1[1].toUpperCase(), value: '' })
        s = s.slice(m1[0].length).trim()
        continue
      }
      const m2 = s.match(/^(FROM|TO|SUBJECT)\s+"([^"]*)"\s*/i)
      if (m2) {
        list.push({ type: m2[1].toUpperCase(), value: m2[2] || '' })
        s = s.slice(m2[0].length).trim()
        continue
      }
      const m3 = s.match(/^BODYSTRUCTURE\s+MULTIPART\s*/i)
      if (m3) {
        list.push({ type: 'HAS_ATTACHMENT', value: '' })
        s = s.slice(m3[0].length).trim()
        continue
      }
      list.push({ type: 'CUSTOM', value: s })
      break
    }
    if (list.length === 0) list.push({ type: 'ALL', value: '' })
    return { search_criteria_list: list }
  }

  useEffect(() => {
    if (isEdit && id) {
      fetchConnector(id).then((connector) => {
        if (connector) {
          const cron = connector.schedule_cron || ''
          const matchingOption = scheduleOptions.find(opt => opt.value === cron && opt.value !== 'custom')
          const config = connector.config || { host: '', port: '993', mailbox: 'INBOX', search_criteria: 'ALL', limit: '10' }
          const { search_criteria_list } = parseSearchCriteria(config)
          const mailboxVal = config.mailbox || 'INBOX'
          const isPredefinedMailbox = mailboxOptions.some(o => o.value === mailboxVal)
          setFormData({
            name: connector.name || '',
            type: connector.type || 'EMAIL',
            description: connector.description || '',
            config: {
              ...config,
              search_criteria_list: search_criteria_list?.length ? search_criteria_list : [{ type: 'ALL', value: '' }],
              mailbox: isPredefinedMailbox ? mailboxVal : 'CUSTOM',
              mailbox_custom: isPredefinedMailbox ? '' : mailboxVal,
            },
            credentials: '',
            schedule_enabled: connector.schedule_enabled || false,
            schedule_cron: cron,
          })
          setScheduleType(matchingOption ? 'predefined' : 'custom')
        }
      })
    } else {
      setFormData(prev => ({ ...prev, type: 'EMAIL' }))
    }
  }, [id, isEdit])

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleConfigChange = (key, value) => {
    setFormData((prev) => ({
      ...prev,
      config: { ...prev.config, [key]: value },
    }))
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const config = { ...formData.config }
      config.search_criteria = buildSearchCriteria()
      config.mailbox = resolveMailbox(config)
      if (isEdit && id) {
        const result = await testConnection(id)
        setTestResult(result)
      } else {
        const result = await connectorService.testConnectionPreview(
          formData.type,
          config,
          formData.credentials
        )
        setTestResult(result)
      }
    } catch (error) {
      setTestResult({
        success: false,
        message: error.response?.data?.message || error.message || 'Erreur lors du test',
      })
    } finally {
      setTesting(false)
    }
  }

  // Construire la chaîne IMAP search_criteria à partir de la liste (critères combinés en AND)
  const buildSearchCriteria = () => {
    const list = formData.config?.search_criteria_list || [{ type: 'ALL', value: '' }]
    const mailbox = formData.config?.mailbox || 'INBOX'
    const parts = []
    for (const { type, value } of list) {
      const v = (value || '').trim()
      if (type === 'FROM' && v) parts.push(`FROM "${v}"`)
      else if (type === 'TO' && mailbox === 'Sent' && v) parts.push(`TO "${v}"`)
      else if (type === 'SUBJECT' && v) parts.push(`SUBJECT "${v}"`)
      else if (type === 'HAS_ATTACHMENT') parts.push('BODYSTRUCTURE MULTIPART')
      else if (type === 'CUSTOM' && v) parts.push(v)
      else if (type === 'ALL' || type === 'UNSEEN' || type === 'RECENT') parts.push(type)
    }
    const filtered = parts.filter(p => p !== 'ALL' || parts.length === 1)
    if (filtered.length === 0) return 'ALL'
    return filtered.join(' ')
  }

  const addSearchCriterion = () => {
    const list = formData.config?.search_criteria_list || [{ type: 'ALL', value: '' }]
    handleConfigChange('search_criteria_list', [...list, { type: 'ALL', value: '' }])
  }

  const removeSearchCriterion = (index) => {
    const list = [...(formData.config?.search_criteria_list || [{ type: 'ALL', value: '' }])]
    list.splice(index, 1)
    if (list.length === 0) list.push({ type: 'ALL', value: '' })
    handleConfigChange('search_criteria_list', list)
  }

  const updateSearchCriterion = (index, field, value) => {
    const list = [...(formData.config?.search_criteria_list || [{ type: 'ALL', value: '' }])]
    if (list[index]) list[index] = { ...list[index], [field]: value }
    handleConfigChange('search_criteria_list', list)
  }

  // Boîte aux lettres réelle à envoyer à l'API (CUSTOM → mailbox_custom)
  const resolveMailbox = (config) => {
    if (config?.mailbox === 'CUSTOM') return (config?.mailbox_custom || '').trim() || 'INBOX'
    return config?.mailbox || 'INBOX'
  }

  const handleSubmit = async () => {
    const config = { ...formData.config }
    config.search_criteria = buildSearchCriteria()
    config.mailbox = resolveMailbox(config)
    const payload = { ...formData, config }
    const result = isEdit ? await updateConnector(id, payload) : await createConnector(payload)
    if (result.success) navigate('/marketplace')
  }

  const renderStep1 = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Type de connecteur</h2>
        <p className="text-gray-600">Connecteur Email (IMAP)</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {connectorTypes.map((type) => {
          const Icon = type.icon
          return (
            <button
              key={type.value}
              onClick={() => handleInputChange('type', type.value)}
              className="p-6 border-2 border-primary-500 bg-primary-50 rounded-lg text-left"
            >
              <Icon className="w-8 h-8 text-primary-600 mb-3" />
              <h3 className="font-semibold text-gray-900 mb-1">{type.label}</h3>
              <p className="text-sm text-gray-600">{type.description}</p>
            </button>
          )
        })}
      </div>
    </div>
  )

  const renderStep2 = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Configuration</h2>
        <p className="text-gray-600">Informations de base et paramètres IMAP</p>
      </div>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Nom du connecteur *</label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => handleInputChange('name', e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
            placeholder="Ex: Ma boîte Gmail"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
          <textarea
            value={formData.description}
            onChange={(e) => handleInputChange('description', e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
            rows={2}
            placeholder="Optionnel"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Serveur IMAP *</label>
          <input
            type="text"
            value={formData.config.host || ''}
            onChange={(e) => handleConfigChange('host', e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
            placeholder="imap.gmail.com"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Port</label>
          <input
            type="number"
            value={formData.config.port || '993'}
            onChange={(e) => handleConfigChange('port', e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
          />
          <p className="mt-1 text-xs text-gray-500">993 (SSL) ou 143 (non-SSL)</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Boîte aux lettres</label>
          <select
            value={mailboxOptions.some(o => o.value === (formData.config.mailbox || 'INBOX')) ? (formData.config.mailbox || 'INBOX') : 'CUSTOM'}
            onChange={(e) => {
              const newMailbox = e.target.value
              handleConfigChange('mailbox', newMailbox)
              if (newMailbox !== 'Sent') {
                const list = (formData.config?.search_criteria_list || []).map(c =>
                  c.type === 'TO' ? { type: 'ALL', value: '' } : c
                )
                if (list.some(c => c.type === 'TO')) handleConfigChange('search_criteria_list', list)
              }
            }}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
          >
            {mailboxOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          {formData.config?.mailbox === 'CUSTOM' && (
            <input
              type="text"
              value={formData.config.mailbox_custom || ''}
              onChange={(e) => handleConfigChange('mailbox_custom', e.target.value)}
              className="mt-2 w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
              placeholder='Ex: [Gmail]/Sent Mail, [Gmail]/Drafts, [Gmail]/Spam'
            />
          )}
          <p className="mt-1 text-xs text-gray-500">
            Gmail : utilisez « Autre » et saisissez par ex. [Gmail]/Spam ou [Gmail]/Brouillons
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Critères de recherche (plusieurs possibles, combinés en ET)</label>
          {(formData.config?.search_criteria_list || [{ type: 'ALL', value: '' }]).map((criterion, index) => (
            <div key={index} className="flex flex-wrap items-start gap-2 mb-2">
              <select
                value={criterion.type === 'TO' && formData.config?.mailbox !== 'Sent' ? 'ALL' : criterion.type}
                onChange={(e) => updateSearchCriterion(index, 'type', e.target.value)}
                className="flex-1 min-w-[180px] px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
              >
                {searchCriteriaOptions
                  .filter((opt) => opt.value !== 'TO' || formData.config?.mailbox === 'Sent')
                  .map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
              </select>
              {(criterion.type === 'FROM' || (criterion.type === 'TO' && formData.config?.mailbox === 'Sent') || criterion.type === 'SUBJECT') && (
                <input
                  type="text"
                  value={criterion.value || ''}
                  onChange={(e) => updateSearchCriterion(index, 'value', e.target.value)}
                  className="flex-1 min-w-[160px] px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                  placeholder={
                    criterion.type === 'FROM'
                      ? 'Ex: sender@example.com'
                      : criterion.type === 'TO'
                        ? 'Ex: recipient@example.com'
                        : 'Ex: mot-clé'
                  }
                />
              )}
              {criterion.type === 'CUSTOM' && (
                <input
                  type="text"
                  value={criterion.value || ''}
                  onChange={(e) => updateSearchCriterion(index, 'value', e.target.value)}
                  className="flex-1 min-w-[200px] px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 font-mono text-sm"
                  placeholder='Ex: UNSEEN FROM "x@y.com"'
                />
              )}
              <button
                type="button"
                onClick={() => removeSearchCriterion(index)}
                className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                title="Supprimer ce critère"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addSearchCriterion}
            className="mt-1 flex items-center gap-2 px-3 py-2 text-sm text-primary-600 hover:bg-primary-50 rounded-lg border border-dashed border-primary-300"
          >
            <Plus className="w-4 h-4" /> Ajouter un critère
          </button>
          <p className="mt-2 text-xs text-gray-500">
            Les critères sont combinés en ET (AND). Ex. : Non lus + Contient pièces jointes = messages non lus avec pièce jointe.
          </p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Nombre d'emails à récupérer</label>
          <input
            type="number"
            value={formData.config.limit || '10'}
            onChange={(e) => handleConfigChange('limit', parseInt(e.target.value) || 10)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
            min={1}
            max={100}
          />
        </div>
      </div>
    </div>
  )

  const renderStep3 = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Identifiants</h2>
        <p className="text-gray-600">Credentials au format JSON (chiffrés avant stockage)</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Credentials (JSON) *</label>
        <textarea
          value={formData.credentials}
          onChange={(e) => handleInputChange('credentials', e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 font-mono text-sm"
          rows={6}
          placeholder='{"host": "imap.gmail.com", "port": 993, "username": "user@gmail.com", "password": "app-password"}'
        />
        <p className="mt-1 text-xs text-gray-500">
          Objet JSON avec: host, port, username, password. Pour Gmail, utilisez un mot de passe d'application.
        </p>
      </div>
    </div>
  )

  const renderStep4 = () => (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Planification & Test</h2>
        <p className="text-gray-600">Optionnel : planification Cron et test de connexion</p>
      </div>
      <div className="space-y-4">
        <div className="flex items-center">
          <input
            type="checkbox"
            id="schedule_enabled"
            checked={formData.schedule_enabled}
            onChange={(e) => {
              handleInputChange('schedule_enabled', e.target.checked)
              if (!e.target.checked) handleInputChange('schedule_cron', '')
            }}
            className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
          />
          <label htmlFor="schedule_enabled" className="ml-2 text-sm font-medium text-gray-700">
            Activer la planification
          </label>
        </div>
        {formData.schedule_enabled && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Expression Cron</label>
            <select
              value={scheduleType === 'custom' ? 'custom' : (formData.schedule_cron || scheduleOptions[0].value)}
              onChange={(e) => {
                const v = e.target.value
                if (v === 'custom') {
                  setScheduleType('custom')
                  if (!formData.schedule_cron || scheduleOptions.some(o => o.value === formData.schedule_cron)) {
                    handleInputChange('schedule_cron', '')
                  }
                } else {
                  setScheduleType('predefined')
                  handleInputChange('schedule_cron', v)
                }
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
            >
              {scheduleOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            {(scheduleType === 'custom' || (formData.schedule_cron && !scheduleOptions.find(o => o.value === formData.schedule_cron && o.value !== 'custom'))) && (
              <input
                type="text"
                value={formData.schedule_cron}
                onChange={(e) => handleInputChange('schedule_cron', e.target.value)}
                className="mt-2 w-full px-4 py-2 border border-gray-300 rounded-lg font-mono text-sm"
                placeholder="0 */6 * * *"
              />
            )}
          </div>
        )}
        <div className="pt-4 border-t">
          <button
            onClick={handleTest}
            disabled={testing || !formData.config?.host || !formData.credentials?.trim()}
            className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {testing ? 'Test en cours...' : 'Tester la connexion'}
          </button>
          {testResult && (
            <div className={`mt-4 p-4 rounded-lg flex items-center ${testResult.success ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
              {testResult.success ? <CheckCircle className="w-5 h-5 mr-2" /> : <XCircle className="w-5 h-5 mr-2" />}
              <span>{testResult.message || (testResult.success ? 'Connexion réussie' : 'Erreur')}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  const canProceedStep2 = formData.type === 'EMAIL'
  const canProceedStep3 = formData.name?.trim() && formData.config?.host?.trim()
  const canProceedStep4 = true
  const canSubmit = formData.name?.trim() && formData.config?.host?.trim() && (isEdit || formData.credentials?.trim())

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">{isEdit ? 'Modifier le connecteur' : 'Nouveau connecteur'}</h1>
        <div className="mt-4 flex items-center space-x-2">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className="flex items-center">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold ${step >= s ? 'bg-primary-600 text-white' : 'bg-gray-200 text-gray-600'}`}>
                {s}
              </div>
              {s < 4 && <div className={`w-16 h-1 ${step > s ? 'bg-primary-600' : 'bg-gray-200'}`} />}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-8">
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
        {step === 4 && renderStep4()}

        <div className="mt-8 flex items-center justify-between pt-6 border-t">
          <button
            onClick={() => (step > 1 ? setStep(step - 1) : navigate('/marketplace'))}
            className="flex items-center px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            {step === 1 ? 'Annuler' : 'Précédent'}
          </button>
          {step < 4 ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={
                (step === 1 && !canProceedStep2) ||
                (step === 2 && !canProceedStep3) ||
                (step === 3 && !canProceedStep4)
              }
              className="flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
            >
              Suivant
              <ArrowRight className="w-4 h-4 ml-2" />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={loading || !canSubmit}
              className="flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {isEdit ? 'Enregistrer' : 'Créer le connecteur'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
