const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

const TOKEN_KEY = 'api_genius_token'

export const UNAUTHORIZED_EVENT = 'api-genius:unauthorized'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export async function api(path, options = {}) {
  const {
    method = 'GET',
    body,
    auth = true,
    headers: extraHeaders = {},
    ...rest
  } = options

  const headers = { ...extraHeaders }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (auth && token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...rest,
    })
  } catch {
    throw new ApiError('Cannot reach the API. Is the backend running?', 0)
  }

  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearToken()
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
      }
    }
    const detail = data && typeof data === 'object' ? data.detail : data
    const message =
      typeof detail === 'string' && detail
        ? detail
        : `Request failed with status ${response.status}`
    throw new ApiError(message, response.status, data)
  }

  return data
}

export const authApi = {
  register: (payload) =>
    api('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) =>
    api('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => api('/auth/me'),
}

export const projectsApi = {
  list: () => api('/projects'),
  get: (projectId) => api(`/projects/${projectId}`),
  create: (name) => api('/projects', { method: 'POST', body: { name } }),
  remove: (projectId) => api(`/projects/${projectId}`, { method: 'DELETE' }),
}

export const threadsApi = {
  list: (projectId) => api(`/projects/${projectId}/threads`),
  create: (projectId, payload) =>
    api(`/projects/${projectId}/threads`, { method: 'POST', body: payload }),
  get: (projectId, threadId) =>
    api(`/projects/${projectId}/threads/${threadId}`),
  documentation: (projectId, threadId) =>
    api(`/projects/${projectId}/threads/${threadId}/documentation`),
  remove: (projectId, threadId) =>
    api(`/projects/${projectId}/threads/${threadId}`, { method: 'DELETE' }),
}

export const workflowApi = {
  run: (threadId) => api(`/threads/${threadId}/run`, { method: 'POST' }),
  review: (threadId, payload) =>
    api(`/threads/${threadId}/review`, { method: 'POST', body: payload }),
  getReview: (threadId) => api(`/threads/${threadId}/review`),
  getState: (threadId) => api(`/threads/${threadId}/workflow`),
}
