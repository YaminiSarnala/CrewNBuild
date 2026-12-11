// ---------------------------------------------------------------------------
// Port of the web app's src/services/apiClient.js.
//
// Differences from web, and why:
//   - localStorage -> expo-secure-store (encrypted keychain / keystore).
//     SecureStore is async, so readStoredAuth() is async and the token is ALSO
//     mirrored into a module-level cache so the axios interceptor stays sync.
//   - window.dispatchEvent -> a tiny subscriber list (no DOM on native).
//   - The app never lets the phone keep cookies. The server hands the tokens
//     out as Set-Cookie headers; they are read from there (sessionTokens) and
//     sent back by hand (sessionHeaders).
// ---------------------------------------------------------------------------
import axios from 'axios'
import * as SecureStore from 'expo-secure-store'

export const AUTH_STORAGE_KEY = 'gharbano_auth'

// The FastAPI backend is served under /api. Everything outside /api is the web
// app itself, which answers any path with its HTML page and a 200 — so a
// missing /api does not fail, it silently returns a web page instead of data.
// Set per build profile in eas.json (EXPO_PUBLIC_API_BASE_URL); local dev
// without it falls back to the live server.
// The server now serves everything under /api/v1. eas.json still sets ".../api"
// for every build profile and is left as it is: it is part of the runtime
// fingerprint, so changing it would stop OTA updates reaching installed builds.
// A base that ends in a bare /api gets /v1 here instead.
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://crewnbuild.com/api/v1')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '/api/v1')

// The app authenticates with Bearer tokens only. React Native's XHR sends and
// stores cookies by default, and the server sets session cookies on login; once
// those cookies come back without an Origin header the server's CSRF guard
// rejects the request with 403 ORIGIN_REQUIRED. So never send cookies.
const NO_COOKIES = { withCredentials: false }

// The server hands out tokens as cookies (login/signup/refresh answer
// `{user, csrf_token}` plus Set-Cookie). Read them from Set-Cookie, falling back
// to the older JSON body.
//
// Two servers are supported:
//   - the current one names its cookies __Secure-octabuild-* and accepts the
//     tokens as Bearer;
//   - the restructured one (crewnbuild-restructure, API under /api/v1) names
//     them __Host-pro_at / __Host-pro_rt, reads the session ONLY from the
//     cookie, and wants X-CSRF-Token plus an allowed Origin on every change.
// The cookie name the server used at sign-in tells which one we talk to, so
// the app sends the matching credentials (sessionMeta below).
const OLD_ACCESS_COOKIES = ['__Secure-octabuild-access']
const OLD_REFRESH_COOKIES = ['__Secure-octabuild-refresh']
const NEW_ACCESS_COOKIES = ['__Host-pro_at', 'pro_at']
const NEW_REFRESH_COOKIES = ['__Host-pro_rt', 'pro_rt']
const ACCESS_COOKIES = [...NEW_ACCESS_COOKIES, ...OLD_ACCESS_COOKIES]
const REFRESH_COOKIES = [...NEW_REFRESH_COOKIES, ...OLD_REFRESH_COOKIES]
const REFRESH_COOKIE = OLD_REFRESH_COOKIES[0]
const API_ORIGIN = API_BASE_URL.replace(/^(https?:\/\/[^/]+).*$/, '$1')
// The restructured server accepts cookie requests only from the web app's own
// origin. When the API lives on its own host (api.<domain>), set
// EXPO_PUBLIC_WEB_ORIGIN to the web app's address (https://crewnbuild.com).
export const WEB_ORIGIN = (process.env.EXPO_PUBLIC_WEB_ORIGIN || API_ORIGIN).replace(/\/+$/, '')
const SESSION_META_KEY = 'crewnbuild_session_meta'

function cookieValue(setCookie, name) {
  // Android joins repeated Set-Cookie headers with ", ", so search the whole text.
  const text = Array.isArray(setCookie) ? setCookie.join('\n') : String(setCookie || '')
  const escaped = name.replace(/[-]/g, '\\-')
  const match = text.match(new RegExp(`(?:^|[\\s,;])${escaped}=([^;,\\s]*)`))
  return match && match[1] && match[1] !== '""' ? decodeURIComponent(match[1]) : null
}

// The first of `names` the response set, as { name, value }.
function firstCookie(setCookie, names) {
  for (const name of names) {
    const value = cookieValue(setCookie, name)
    if (value) return { name, value }
  }
  return null
}

// --- session meta (restructured server only) --------------------------------
// { accessCookie, refreshCookie, csrfToken } — null on the current server.
let sessionMeta = null

export function getSessionMeta() {
  return sessionMeta
}

async function writeSessionMeta(meta) {
  sessionMeta = meta
  try {
    if (meta) await SecureStore.setItemAsync(SESSION_META_KEY, JSON.stringify(meta))
    else await SecureStore.deleteItemAsync(SESSION_META_KEY)
  } catch {
    /* keychain unavailable: the in-memory copy still works for this session */
  }
}

async function readSessionMeta() {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_META_KEY)
    sessionMeta = raw ? JSON.parse(raw) : null
  } catch {
    sessionMeta = null
  }
  return sessionMeta
}

// Remember which cookies and which CSRF token a sign-in / refresh answer carried.
function rememberSessionMeta(response) {
  const setCookie = response?.headers?.['set-cookie']
  const access = firstCookie(setCookie, ACCESS_COOKIES)
  const refresh = firstCookie(setCookie, REFRESH_COOKIES)
  const csrfToken = typeof response?.data?.csrf_token === 'string' ? response.data.csrf_token : null
  if (access && NEW_ACCESS_COOKIES.includes(access.name)) {
    writeSessionMeta({
      accessCookie: access.name,
      refreshCookie: refresh?.name || access.name.replace('_at', '_rt'),
      csrfToken: csrfToken || sessionMeta?.csrfToken || null,
    })
  } else if (access) {
    writeSessionMeta(null)
  } else if (csrfToken && sessionMeta) {
    writeSessionMeta({ ...sessionMeta, csrfToken })
  }
}

export function sessionTokens(response) {
  const data = response?.data || {}
  const setCookie = response?.headers?.['set-cookie']
  rememberSessionMeta(response)
  return {
    access_token: data.access_token || firstCookie(setCookie, ACCESS_COOKIES)?.value || null,
    refresh_token: data.refresh_token || firstCookie(setCookie, REFRESH_COOKIES)?.value || null,
  }
}

// The headers that carry the session to the server: Bearer for the current
// server, the cookie (+ Origin, + CSRF token on changes) for the restructured one.
export function sessionHeaders(accessToken, method = 'GET') {
  const headers = {}
  if (!accessToken) return headers
  headers.Authorization = `Bearer ${accessToken}`
  if (sessionMeta?.accessCookie) {
    headers.Cookie = `${sessionMeta.accessCookie}=${accessToken}`
    headers.Origin = WEB_ORIGIN
    const safe = ['GET', 'HEAD', 'OPTIONS'].includes(String(method || 'GET').toUpperCase())
    if (!safe && sessionMeta.csrfToken) headers['X-CSRF-Token'] = sessionMeta.csrfToken
  }
  return headers
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  ...NO_COOKIES,
})

// --- token cache -----------------------------------------------------------
// Kept in memory so request interceptors remain synchronous.
let cachedAuth = null


export function getCachedAuth() {
  return cachedAuth
}

export async function readStoredAuth() {
  try {
    const raw = await SecureStore.getItemAsync(AUTH_STORAGE_KEY)
    cachedAuth = raw ? JSON.parse(raw) : null
        await readSessionMeta()
    return cachedAuth
  } catch {
    await SecureStore.deleteItemAsync(AUTH_STORAGE_KEY).catch(() => {})
    cachedAuth = null
    return null
  }
}

export async function writeStoredAuth(authPayload) {
  cachedAuth = authPayload
  try {
    await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(authPayload))
  } catch {
    /* keychain unavailable — in-memory cache still works for this session */
  }
}

export async function clearStoredAuth() {
  cachedAuth = null
    await writeSessionMeta(null)
  try {
    await SecureStore.deleteItemAsync(AUTH_STORAGE_KEY)
  } catch {
    /* noop */
  }
}

// --- session broadcasts (replace window CustomEvents) ----------------------
const expiryListeners = new Set()
const refreshListeners = new Set()

export function onAuthExpired(listener) {
  expiryListeners.add(listener)
  return () => expiryListeners.delete(listener)
}

// Redux keeps its own copy of the tokens; this tells it about a renewed pair.
export function onAuthRefreshed(listener) {
  refreshListeners.add(listener)
  return () => refreshListeners.delete(listener)
}

function broadcast(listeners, payload) {
  listeners.forEach((listener) => {
    try {
      listener(payload)
    } catch {
      /* a bad listener must not break the others */
    }
  })
}

async function endSession() {
  await clearStoredAuth()
  broadcast(expiryListeners)
}

// Requests that must never trigger a refresh of their own.
const NO_REFRESH_PATHS = ['/auth/refresh', '/auth/login', '/auth/signup', '/auth/logout']

// --- interceptors ----------------------------------------------------------
apiClient.interceptors.request.use((config) => {
  if (cachedAuth?.accessToken) {
    Object.assign(config.headers, sessionHeaders(cachedAuth.accessToken, config.method))
  }
  // Let axios set the multipart boundary itself for FormData bodies.
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type']
  }
  return config
})

// One refresh at a time: several screens hitting an expired token together
// must make a single /auth/refresh call, not one each.
let refreshInFlight = null

/**
 * Whether a failed refresh means the session is really over: the server
 * refused the refresh token (401 / 403). A network error, a timeout or a
 * server error (5xx, e.g. during a deploy) is temporary: the session is kept
 * and the next request tries again.
 */
export function isSessionRefused(error) {
  const status = error?.response?.status
  return status === 401 || status === 403 || Boolean(error?.refused)
}

// The live server rotates refresh tokens; a refresh token that was already
// renewed is answered with REFRESH_SUPERSEDED (web callEndpoint treats it as
// "already refreshed", not as a sign-out).
function isSuperseded(error) {
  const detail = error?.response?.data?.detail
  return detail === 'REFRESH_SUPERSEDED' || detail?.code === 'REFRESH_SUPERSEDED'
}

export function refreshSession() {
  if (refreshInFlight) return refreshInFlight
  const stored = cachedAuth
  if (!stored?.refreshToken) return Promise.reject(new Error('no refresh token'))

  // A bare axios call, so a failing refresh cannot pass back through the
  // interceptor below and try to refresh itself.
  refreshInFlight = axios
    .post(
      `${API_BASE_URL}/auth/refresh`,
      { refresh_token: stored.refreshToken },
      {
        timeout: 30000,
        ...NO_COOKIES,
        // The server reads the refresh token only from its cookie, and a
        // cookie-carrying request must name an allowed Origin.
        headers: {
                Cookie: `${sessionMeta?.refreshCookie || REFRESH_COOKIE}=${stored.refreshToken}`,
          Origin: sessionMeta ? WEB_ORIGIN : API_ORIGIN,
        },
      },
    )
    .then(async (response) => {
   
      // Signed out or switched account while this was in flight: writing the
      // answer back would sign the old account in again.
      if (cachedAuth?.refreshToken !== stored.refreshToken) {
        const superseded = new Error('session changed during refresh')
        superseded.superseded = true
        throw superseded
      }
      const tokens = sessionTokens(response)
      const session = {
        user: response.data.user,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
      }
      if (!session.accessToken || !session.refreshToken) {
        throw new Error('refresh answered without tokens')
      }
      await writeStoredAuth(session)
      broadcast(refreshListeners, session)
      return session
    })
    .catch(async (error) => {
      if (!isSuperseded(error)) throw error
      // Already renewed: use the newer pair if this phone saved it (another
      // refresh finished first); otherwise this phone's token is stale for good.
      const latest = cachedAuth?.refreshToken && cachedAuth.refreshToken !== stored.refreshToken
        ? cachedAuth
        : await readStoredAuth()
      if (latest?.accessToken && latest.refreshToken && latest.refreshToken !== stored.refreshToken) {
        broadcast(refreshListeners, latest)
        return latest
      }
      const refused = new Error('refresh token already used')
      refused.refused = true
      refused.response = error.response
      throw refused
    })
    .finally(() => {
      refreshInFlight = null
    })
  return refreshInFlight
}

// An HTML page where JSON was expected means the request missed the API
// (wrong path or prefix). Fail loudly instead of handing a string to screens.
function looksLikeHtml(response) {
  const type = String(response.headers?.['content-type'] || '')
  return type.includes('text/html') && typeof response.data === 'string'
}

apiClient.interceptors.response.use(
  (response) => {

        // GET /auth/session (and others) hand back the current CSRF token.
    if (sessionMeta && typeof response?.data?.csrf_token === 'string' && response.data.csrf_token !== sessionMeta.csrfToken) {
      writeSessionMeta({ ...sessionMeta, csrfToken: response.data.csrf_token })
    }
    if (looksLikeHtml(response)) {
      const error = new Error(`Unexpected HTML from ${response.config?.url} — not an API route.`)
      error.config = response.config
      error.response = { ...response, status: 404, data: { detail: 'This feature is not available right now.' } }
      return Promise.reject(error)
    }
    return response
  },
  async (error) => {
    const request = error.config
    const status = error.response?.status
    const path = String(request?.url || '')
    const exempt = NO_REFRESH_PATHS.some((p) => path.includes(p))

    // The access token expired: refresh once and replay. Sign out only when the
    // server refuses the refresh (401 / 403); on no network, a timeout or a 5xx
    // keep the session, fail just this request, and let the next one retry.
    if (status === 401 && request && !request._retriedAfterRefresh && !exempt) {
      request._retriedAfterRefresh = true
      try {
        const session = await refreshSession()
        request.headers = { ...request.headers, ...sessionHeaders(session.accessToken, request.method) }
                return apiClient(request)
      } catch (refreshError) {
        if (!refreshError?.superseded && isSessionRefused(refreshError)) await endSession()
        return Promise.reject(error)
      }
    }
    return Promise.reject(error)
  },
)

// --- helpers ---------------------------------------------------------------

/** Port of the web `imageUrl()`: a server-relative path as an absolute URL. */
export function imageUrl(path) {
  if (!path) return ''
  if (path.startsWith('http') || path.startsWith('file:') || path.startsWith('data:')) return path
  return `${API_BASE_URL}${path}`
}

/**
 * An expo-image / expo-video source for a stored path. The live server reads
 * the token for /files/ only from the Authorization header (?token= answers
 * 401), so uploaded files are requested with the header, not the query.
 */
export function imageSource(path) {
  if (!path) return null
  const uri = imageUrl(path)
  if (path.startsWith('/files/') && cachedAuth?.accessToken) {
    return { uri: `${API_BASE_URL}${path}`, headers: sessionHeaders(cachedAuth.accessToken) }
    }
  return { uri }
}

/** Port of the web `websocketUrl()` — used by the chat screen. */
export function websocketUrl(path) {
  return `${API_BASE_URL.replace(/^http/, 'ws')}${path}`
}

/** Normalises FastAPI error shapes (string detail OR pydantic error array). */
export function apiErrorMessage(error, fallbackMessage) {
  const detail = error?.response?.data?.detail
  if (Array.isArray(detail)) return detail[0]?.msg || fallbackMessage
  if (typeof detail === 'string') return detail
  if (typeof detail?.message === 'string') return detail.message
  if (error?.message === 'Network Error') {
    return 'Cannot reach the server. Check your internet connection and try again.'
  }
  return fallbackMessage
}