import { joinApiUrl, resolveApiBaseUrl } from './apiBaseUrl'
import { createOperationId, getActiveAccountKey, getCachedRecord, saveCachedRecord, saveOperation, setActiveAccountKey } from './offline/offlineStore'

let csrfToken: string | null = null
let sessionToken: string | null = (() => {
  try { return window.sessionStorage.getItem('warbridge_session_token') } catch { return null }
})()

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra }
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
  return headers
}

const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL)
const apiUrl = (path: string) => joinApiUrl(API_BASE_URL, path)

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

async function ensureCsrf() {
  if (!csrfToken) {
    const response = await fetch(apiUrl('/api/csrf'), { credentials: 'include' })
    if (!response.ok) throw new Error('Could not initialize the API session')
    const data = await response.json() as { csrfToken: string }
    csrfToken = data.csrfToken
  }
  return csrfToken
}

async function readResponse(response: Response) {
  const data = await response.json().catch(() => ({ error: 'Unexpected server response' }))
  if (!response.ok) throw new ApiError(data.error || 'Request failed', response.status)
  return data
}

function isNetworkFailure(error: unknown) {
  return error instanceof TypeError || (typeof DOMException !== 'undefined' && error instanceof DOMException)
}

const OFFLINE_READ_CACHE_KEYS: Record<string, string> = {
  '/api/public/shelters': 'public:shelters',
  '/api/public/accommodations': 'public:accommodations',
  '/api/public/services': 'public:services',
  '/api/public/alerts': 'public:alerts',
}

function isSafeOfflineMutation(path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE') {
  if (path.startsWith('/api/auth/') || path.startsWith('/api/admin/') || path.startsWith('/api/ai/')) return false
  if (path === '/api/sms/incoming' || path === '/api/missed-call/incoming') return false
  if (method === 'DELETE') return false
  return (
    path === '/api/sos' ||
    /^\/api\/sos\/[^/]+\/(?:claim|escalate|resolve)$/.test(path) ||
    /^\/api\/requests(?:\/[^/]+)?(?:\/[^/]+)?$/.test(path) ||
    /^\/api\/resource-requests(?:\/[^/]+)?(?:\/[^/]+)?$/.test(path) ||
    /^\/api\/inventory(?:\/[^/]+)?$/.test(path) ||
    /^\/api\/listings\/[^/]+\/[^/]+(?:\/[^/]+)?$/.test(path) ||
    /^\/api\/(shelters|accommodations|services|alerts|ratings|reports)(?:\/[^/]+)?(?:\/[^/]+)?$/.test(path)
  )
}

async function queueMutation(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body: Record<string, unknown> = {}) {
  if (!isSafeOfflineMutation(path, method)) throw new Error('This action requires an online secure session and will not be queued offline.')
  const operationId = createOperationId()
  const now = new Date().toISOString()
  await saveOperation({
    id: operationId,
    accountKey: getActiveAccountKey(),
    method,
    path,
    body: { ...body, offline_operation_id: operationId },
    createdAt: now,
    updatedAt: now,
    status: 'pending',
    attempts: 0,
  })
  window.dispatchEvent(new CustomEvent('warbridge:offline-operation-saved', { detail: { operationId, path } }))
  if (path === '/api/sos') window.dispatchEvent(new CustomEvent('warbridge:offline-sos-queued', { detail: { operationId } }))
  return { ok: true, offlineQueued: true, operationId }
}

export const api = {
  async get<T>(path: string): Promise<T> {
    const cacheKey = OFFLINE_READ_CACHE_KEYS[path]
    if (!navigator.onLine && cacheKey) {
      const cached = await getCachedRecord<T>(cacheKey).catch(() => undefined)
      if (cached) return cached.value
    }

    try {
      const response = await fetch(apiUrl(path), { credentials: 'include', headers: authHeaders() })
      const data = await readResponse(response) as T
      if (cacheKey) await saveCachedRecord(cacheKey, data).catch(() => undefined)
      return data
    } catch (error) {
      if (cacheKey && isNetworkFailure(error)) {
        const cached = await getCachedRecord<T>(cacheKey).catch(() => undefined)
        if (cached) return cached.value
      }
      throw error
    }
  },
  async post<T = unknown>(path: string, body: Record<string, unknown> = {}): Promise<T> {
    if (!navigator.onLine) return queueMutation('POST', path, body) as Promise<T>
    try {
      const token = await ensureCsrf()
      const response = await fetch(apiUrl(path), {
        method: 'POST', credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json', 'X-CSRF-Token': token }),
        body: JSON.stringify(body),
      })
      return readResponse(response) as Promise<T>
    } catch (error) {
      if (isNetworkFailure(error) && isSafeOfflineMutation(path, 'POST')) {
        return queueMutation('POST', path, body) as Promise<T>
      }
      throw error
    }
  },
  async patch<T = unknown>(path: string, body: Record<string, unknown>): Promise<T> {
    if (!navigator.onLine) return queueMutation('PATCH', path, body) as Promise<T>
    try {
      const token = await ensureCsrf()
      const response = await fetch(apiUrl(path), {
        method: 'PATCH', credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json', 'X-CSRF-Token': token }),
        body: JSON.stringify(body),
      })
      return readResponse(response) as Promise<T>
    } catch (error) {
      if (isNetworkFailure(error) && isSafeOfflineMutation(path, 'PATCH')) {
        return queueMutation('PATCH', path, body) as Promise<T>
      }
      throw error
    }
  },
  async resetCsrf() { csrfToken = null; await ensureCsrf() },
  setCsrfToken(token: string) { csrfToken = token },
  setSessionToken(token: string | null) {
    sessionToken = token
    if (!token) setActiveAccountKey(null)
    try { if (token) window.sessionStorage.setItem('warbridge_session_token', token); else window.sessionStorage.removeItem('warbridge_session_token') } catch {}
  },
  setAccountKey(accountKey: string | null) { setActiveAccountKey(accountKey) },
}
