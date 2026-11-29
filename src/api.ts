let csrfToken: string | null = null

function resolveApiBaseUrl() {
  const configuredUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim()
  if (!configuredUrl) return ''

  let parsedUrl: URL
  try {
    parsedUrl = new URL(configuredUrl)
  } catch {
    throw new Error('VITE_API_BASE_URL must be an HTTP(S) backend URL, not a database URL')
  }

  if (
    !['http:', 'https:'].includes(parsedUrl.protocol) ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.pathname !== '/' ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new Error('VITE_API_BASE_URL must be an HTTP(S) backend origin, not a database URL')
  }

  return parsedUrl.origin
}

// This is the backend origin only. Database URLs belong exclusively in the
// Flask environment and must never be exposed through Vite's VITE_* variables.
const API_BASE_URL = resolveApiBaseUrl()

const apiUrl = (path: string) => `${API_BASE_URL}${path}`

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

async function ensureCsrf() {
  if (!csrfToken) {
    const response = await fetch(apiUrl('/api/csrf'), {
      credentials: 'include',
    })

    if (!response.ok) {
      throw new Error('Could not initialize the API session')
    }

    const data = await response.json() as { csrfToken: string }
    csrfToken = data.csrfToken
  }

  return csrfToken
}

async function readResponse(response: Response) {
  const data = await response.json().catch(() => ({
    error: 'Unexpected server response',
  }))

  if (!response.ok) {
    throw new ApiError(data.error || 'Request failed', response.status)
  }

  return data
}

export const api = {
  async get<T>(path: string): Promise<T> {
    const response = await fetch(apiUrl(path), {
      credentials: 'include',
    })

    return readResponse(response) as Promise<T>
  },

  async post<T = unknown>(
    path: string,
    body: Record<string, unknown> = {},
  ): Promise<T> {
    const token = await ensureCsrf()

    const response = await fetch(apiUrl(path), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': token,
      },
      body: JSON.stringify(body),
    })

    return readResponse(response) as Promise<T>
  },

  async patch<T = unknown>(
    path: string,
    body: Record<string, unknown>,
  ): Promise<T> {
    const token = await ensureCsrf()

    const response = await fetch(apiUrl(path), {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': token,
      },
      body: JSON.stringify(body),
    })

    return readResponse(response) as Promise<T>
  },

  async resetCsrf() {
    csrfToken = null
    await ensureCsrf()
  },

  setCsrfToken(token: string) {
    csrfToken = token
  },
}
