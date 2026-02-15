import { create } from 'zustand'
import { connectorService } from '../services/api'

export const useConnectorStore = create((set, get) => ({
  connectors: [],
  selectedConnector: null,
  loading: false,
  error: null,

  fetchConnectors: async () => {
    set({ loading: true, error: null })
    try {
      const data = await connectorService.getAll()
      set({ connectors: Array.isArray(data) ? data : (data.results || []), loading: false })
    } catch (error) {
      set({ error: error.message, loading: false })
    }
  },

  fetchConnector: async (id) => {
    set({ loading: true, error: null })
    try {
      const data = await connectorService.getById(id)
      set({ selectedConnector: data, loading: false })
      return data
    } catch (error) {
      set({ error: error.message, loading: false })
      throw error
    }
  },

  createConnector: async (connectorData) => {
    set({ loading: true, error: null })
    try {
      const data = await connectorService.create(connectorData)
      set((state) => ({
        connectors: [...state.connectors, data],
        loading: false,
      }))
      return { success: true, data }
    } catch (error) {
      const err = error.response?.data || error.message
      set({ error: err, loading: false })
      return { success: false, error: err }
    }
  },

  updateConnector: async (id, connectorData) => {
    set({ loading: true, error: null })
    try {
      const data = await connectorService.update(id, connectorData)
      set((state) => ({
        connectors: state.connectors.map((c) => (c.id === parseInt(id) ? data : c)),
        selectedConnector: state.selectedConnector?.id === parseInt(id) ? data : state.selectedConnector,
        loading: false,
      }))
      return { success: true, data }
    } catch (error) {
      const err = error.response?.data || error.message
      set({ error: err, loading: false })
      return { success: false, error: err }
    }
  },

  deleteConnector: async (id) => {
    set({ loading: true, error: null })
    try {
      await connectorService.delete(id)
      set((state) => ({
        connectors: state.connectors.filter((c) => c.id !== parseInt(id)),
        selectedConnector: state.selectedConnector?.id === parseInt(id) ? null : state.selectedConnector,
        loading: false,
      }))
      return { success: true }
    } catch (error) {
      const err = error.response?.data || error.message
      set({ error: err, loading: false })
      return { success: false, error: err }
    }
  },

  testConnection: async (id) => {
    set({ loading: true, error: null })
    try {
      const result = await connectorService.testConnection(id)
      set((state) => ({
        connectors: state.connectors.map((c) =>
          c.id === id ? { ...c, status: result.success ? 'ACTIVE' : 'ERROR' } : c
        ),
        loading: false,
      }))
      return result
    } catch (error) {
      const err = error.response?.data?.message || error.message
      set((state) => ({
        connectors: state.connectors.map((c) => (c.id === id ? { ...c, status: 'ERROR' } : c)),
        error: err,
        loading: false,
      }))
      return { success: false, message: err }
    }
  },

  executeConnector: async (id) => {
    set({ loading: true, error: null })
    try {
      const result = await connectorService.execute(id)
      set({ loading: false })
      return result
    } catch (error) {
      set({ error: error.response?.data || error.message, loading: false })
      return { success: false, error: error.response?.data || error.message }
    }
  },

  duplicateConnector: async (id, name = null) => {
    set({ loading: true, error: null })
    try {
      const result = await connectorService.duplicate(id, name)
      if (result.success && result.data) {
        set((state) => ({
          connectors: [...state.connectors, result.data],
          loading: false,
        }))
      } else {
        set({ loading: false })
      }
      return result
    } catch (error) {
      set({ error: error.response?.data || error.message, loading: false })
      return { success: false, error: error.response?.data || error.message }
    }
  },

  clearError: () => set({ error: null }),
}))
