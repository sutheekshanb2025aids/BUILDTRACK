import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL || '/api/v1'

export const api = axios.create({
  baseURL,
  timeout: 10000,
  withCredentials: true,
})

const refreshClient = axios.create({
  baseURL,
  timeout: 10000,
  withCredentials: true,
})

let getAccessToken = () => null
let onTokenRefreshed = () => {}
let onAuthenticationExpired = () => {}
let refreshInFlight

function requestRefresh() {
  if (!refreshInFlight) {
    refreshInFlight = refreshClient.post('/auth/refresh')
      .then((response) => response.data.data)
      .finally(() => {
        refreshInFlight = undefined
      })
  }
  return refreshInFlight
}

export function configureAuthInterceptors(callbacks) {
  getAccessToken = callbacks.getAccessToken
  onTokenRefreshed = callbacks.onTokenRefreshed
  onAuthenticationExpired = callbacks.onAuthenticationExpired
}

api.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config
    const excludedAuthRequests = [
      '/auth/login',
      '/auth/register',
      '/auth/refresh',
      '/auth/forgot-password',
      '/auth/reset-password',
    ]
    if (
      error.response?.status !== 401
      || !request
      || request._authRetry
      || excludedAuthRequests.some((path) => request.url?.startsWith(path))
    ) {
      return Promise.reject(error)
    }

    request._authRetry = true
    try {
      const session = await requestRefresh()
      onTokenRefreshed(session)
      request.headers.Authorization = `Bearer ${session.accessToken}`
      return api(request)
    } catch (refreshError) {
      onAuthenticationExpired()
      return Promise.reject(refreshError)
    }
  },
)

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials).then(({ data }) => data.data),
  register: (details) => api.post('/auth/register', details).then(({ data }) => data.data),
  refresh: requestRefresh,
  logout: () => api.post('/auth/logout').then(({ data }) => data.data),
  logoutAll: () => api.post('/auth/logout-all').then(({ data }) => data.data),
  forgotPassword: (details) => api.post('/auth/forgot-password', details).then(({ data }) => data),
  resetPassword: (details) => api.post('/auth/reset-password', details).then(({ data }) => data),
  changePassword: (details) => api.post('/auth/change-password', details).then(({ data }) => data),
}

export function apiErrorMessage(error) {
  return error.response?.data?.message || 'The request could not be completed. Please try again.'
}
