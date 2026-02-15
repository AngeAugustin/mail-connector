import { create } from 'zustand'
import { logService, connectorService } from '../services/api'

export const useLogStore = create((set) => ({
  logs: [],
  loading: false,
  error: null,

  fetchLogs: async () => {
    set({ loading: true, error: null })
    try {
      const data = await logService.getAll()
      set({ logs: Array.isArray(data) ? data : (data.results || data), loading: false })
    } catch (error) {
      set({ error: error.message, loading: false })
    }
  },

  fetchConnectorLogs: async (connectorId) => {
    set({ loading: true, error: null })
    try {
      const data = await connectorService.getLogs(connectorId)
      set({ logs: Array.isArray(data) ? data : (data.results || data), loading: false })
    } catch (error) {
      set({ error: error.message, loading: false })
    }
  },
}))
