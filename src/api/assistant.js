import { API_BASE_URL, apiClient, getCachedAuth, refreshSession, sessionHeaders } from './client'

// The Viswa assistant, as the LIVE web (crewnbuild.com ChatPanel) calls it:
//   GET    /assistant/welcome               greeting + suggestion chips
//   GET    /assistant/history               a signed-in user's saved chat
//   DELETE /assistant/history               "Clear chat"
//   PUT    /assistant/messages/{id}/vote    👍 / 👎 on one saved answer
//   POST   /assistant/chat                  the answer, streamed as server-sent events
// The server works out who is signed in from the access token; no user id is sent.

export async function assistantWelcome() {
  return (await apiClient.get('/assistant/welcome')).data
}

export async function assistantHistory() {
  return (await apiClient.get('/assistant/history')).data
}

export async function clearAssistantHistory() {
  return (await apiClient.delete('/assistant/history')).data
}

export async function voteAssistantMessage(messageId, vote) {
  return (await apiClient.put(`/assistant/messages/${encodeURIComponent(messageId)}/vote`, { vote })).data
}

/** An HTTP refusal from /assistant/chat; `status` picks the message shown. */
export class AssistantError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

const CHAT_TIMEOUT_MS = 90000

// XMLHttpRequest, not fetch: React Native hands an XHR's text over piece by
// piece (onprogress) as the server streams it, which is what a chat answer
// needs. Resolves with { status, text } once the server is done.
function postChat(payload, onText) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE_URL}/assistant/chat`)
    xhr.timeout = CHAT_TIMEOUT_MS
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      // Android asks for gzip by default, and the server then holds a compressed
      // stream back until the connection times out (~60 s): ask for it plain.
      'Accept-Encoding': 'identity',
      ...sessionHeaders(getCachedAuth()?.accessToken, 'POST'),
    }
    Object.entries(headers).forEach(([name, value]) => xhr.setRequestHeader(name, value))
    xhr.onprogress = () => {
      if (xhr.status >= 200 && xhr.status < 300) onText?.(xhr.responseText || '')
    }
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText || '' })
    xhr.onerror = () => reject(new AssistantError('', 503))
    xhr.ontimeout = () => reject(new AssistantError('', 503))
    xhr.send(JSON.stringify(payload))
  })
}

const parseJson = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

// "event: delta\ndata: {...}\n\n" blocks -> [{ event, data }]
function parseEvents(chunk) {
  return chunk
    .split(/\r?\n\r?\n/)
    .map((block) => {
      const lines = block.split(/\r?\n/)
      const event = lines.find((line) => line.startsWith('event:'))?.slice(6).trim()
      const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n')
      if (!event || !data) return null
      try {
        return { event, data: JSON.parse(data) }
      } catch {
        return null
      }
    })
    .filter(Boolean)
}

/**
 * Ask Viswa. `onDelta(text)` gets each piece of the answer as it arrives and
 * `onReset()` means "start the answer again"; resolves with the final
 * { answer, buttons, suggestions, message_id }.
 */
export async function streamAssistantChat(payload, { onDelta, onReset } = {}) {
  let done = null
  const handle = ({ event, data }) => {
    if (event === 'delta') onDelta?.(data.text || '')
    else if (event === 'reset') onReset?.()
    else if (event === 'done') done = data
    else if (event === 'error') throw new AssistantError(data.message || '', 503)
  }
  // Events are handled as soon as a whole one ("...\n\n") has arrived.
  let used = 0
  const onText = (text) => {
    const end = text.lastIndexOf('\n\n')
    if (end < used) return
    parseEvents(text.slice(used, end)).forEach(handle)
    used = end + 2
  }

  let response = await postChat(payload, onText)

  // An expired access token: renew it once and ask again (axios does this for
  // every other call; this one is a bare XHR to read the stream).
  if (response.status === 401 && getCachedAuth()?.refreshToken) {
    const renewed = await refreshSession().catch(() => null)
    if (renewed) response = await postChat(payload, onText)
  }
  // The web's CSRF retry: GET /auth/session hands out a fresh token.
  if (response.status === 403 && parseJson(response.text)?.detail?.code === 'CSRF_FAILED') {
    await apiClient.get('/auth/session').catch(() => {})
    response = await postChat(payload, onText)
  }
  if (response.status < 200 || response.status >= 300) {
    const detail = parseJson(response.text)?.detail
    throw new AssistantError((typeof detail === 'string' ? detail : detail?.message) || '', response.status)
  }

  // Whatever had not been handled yet (all of it, if no progress came).
  parseEvents(response.text.slice(used)).forEach(handle)
  if (!done) throw new AssistantError('', 503)
  return done
}
