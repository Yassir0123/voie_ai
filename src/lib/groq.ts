export type ChatRole = 'system' | 'user' | 'assistant'

export interface ChatMessage {
  role: ChatRole
  content: string
}

interface GroqChoice {
  message?: ChatMessage
}

interface GroqResponse {
  choices?: GroqChoice[]
}

const DEFAULT_API_URL = 'https://api.groq.com/openai/v1/chat/completions'
const DEFAULT_MODEL = 'llama-3.1-8b-instant'

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504])
const MAX_RETRIES = 3

function retryDelay(attempt: number, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const seconds = parseInt(retryAfterHeader, 10)
    if (!isNaN(seconds)) return seconds * 1000
  }
  return Math.min(1000 * 2 ** attempt, 8000)
}

export async function requestChatCompletion(messages: ChatMessage[]): Promise<string> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY?.trim()
  const apiUrl = import.meta.env.VITE_GROQ_API_URL?.trim() || DEFAULT_API_URL
  const model = import.meta.env.VITE_GROQ_MODEL?.trim() || DEFAULT_MODEL

  if (!apiKey) {
    throw new Error('Missing VITE_GROQ_API_KEY in .env')
  }

  let lastError: Error | null = null

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages,
      }),
    })

    if (response.ok) {
      const data = (await response.json()) as GroqResponse
      const reply = data.choices?.[0]?.message?.content?.trim()
      if (!reply) {
        throw new Error('Groq returned an empty response')
      }
      return reply
    }

    if (RETRYABLE_STATUSES.has(response.status) && attempt < MAX_RETRIES) {
      const delay = retryDelay(attempt, response.headers.get('retry-after'))
      lastError = new Error(`Groq ${response.status} — retry ${attempt + 1}/${MAX_RETRIES}`)
      await new Promise((resolve) => window.setTimeout(resolve, delay))
      continue
    }

    const errorText = await response.text()
    throw new Error(errorText || `Groq request failed (${response.status})`)
  }

  throw lastError ?? new Error('Groq request failed after retries')
}
