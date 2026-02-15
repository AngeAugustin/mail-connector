import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token')
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true
      try {
        const refreshToken = localStorage.getItem('refresh_token')
        if (refreshToken) {
          const response = await axios.post(`${API_BASE_URL}/auth/token/refresh/`, { refresh: refreshToken })
          const { access } = response.data
          localStorage.setItem('access_token', access)
          originalRequest.headers.Authorization = `Bearer ${access}`
          return api(originalRequest)
        }
      } catch (refreshError) {
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        window.location.href = '/login'
        return Promise.reject(refreshError)
      }
    }
    return Promise.reject(error)
  }
)

export const authService = {
  login: async (username, password) => {
    const response = await api.post('/auth/token/', { username, password })
    return response.data
  },
  logout: () => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
  },
}

export const connectorService = {
  getAll: async () => {
    const response = await api.get('/connectors/')
    return response.data.results ?? response.data
  },
  getById: async (id) => {
    const response = await api.get(`/connectors/${id}/`)
    return response.data
  },
  create: async (data) => {
    const response = await api.post('/connectors/', data)
    return response.data
  },
  update: async (id, data) => {
    const response = await api.put(`/connectors/${id}/`, data)
    return response.data
  },
  delete: async (id) => {
    await api.delete(`/connectors/${id}/`)
  },
  testConnection: async (id) => {
    const response = await api.post(`/connectors/${id}/test_connection/`, {})
    return response.data
  },
  testConnectionPreview: async (type, config, credentials) => {
    const response = await api.post('/connectors/test-preview/', {
      type,
      config,
      credentials: credentials || '{}',
    })
    return response.data
  },
  execute: async (id) => {
    const response = await api.post(`/connectors/${id}/execute/`)
    return response.data
  },
  getLogs: async (id) => {
    const response = await api.get(`/connectors/${id}/logs/`)
    return response.data
  },
  duplicate: async (id, name = null) => {
    const response = await api.post(`/connectors/${id}/duplicate/`, name ? { name } : {})
    return response.data
  },
}

export const logService = {
  getAll: async () => {
    const response = await api.get('/logs/')
    return response.data.results ?? response.data
  },
  getById: async (id) => {
    const response = await api.get(`/logs/${id}/`)
    return response.data
  },
}

export default api
