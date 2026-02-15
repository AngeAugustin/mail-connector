import { create } from 'zustand'
import { authService } from '../services/api'

export const useAuthStore = create((set) => ({
  isAuthenticated: !!localStorage.getItem('access_token'),
  user: null,
  loading: false,
  error: null,

  login: async (username, password) => {
    set({ loading: true, error: null })
    try {
      const data = await authService.login(username, password)
      localStorage.setItem('access_token', data.access)
      localStorage.setItem('refresh_token', data.refresh)
      set({ isAuthenticated: true, loading: false })
      return { success: true }
    } catch (error) {
      const errorMessage = error.response?.data?.detail || 'Erreur de connexion'
      set({ error: errorMessage, loading: false })
      return { success: false, error: errorMessage }
    }
  },

  logout: () => {
    authService.logout()
    set({ isAuthenticated: false, user: null })
  },
}))
