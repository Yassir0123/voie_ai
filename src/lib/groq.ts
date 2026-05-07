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

interface ChatCompletionOptions {
  temperature?: number
}

export async function requestChatCompletion(
  messages: ChatMessage[],
  options: ChatCompletionOptions = {},
): Promise<string> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY?.trim()
  const apiUrl = import.meta.env.VITE_GROQ_API_URL?.trim() || DEFAULT_API_URL
  const model = import.meta.env.VITE_GROQ_MODEL?.trim() || DEFAULT_MODEL
  const temperature = options.temperature ?? 0.2

  if (!apiKey) {
    throw new Error('Missing VITE_GROQ_API_KEY in frontend-chat/.env')
  }

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature,
      messages,
    }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(errorText || 'Groq request failed')
  }

  const data = (await response.json()) as GroqResponse
  const reply = data.choices?.[0]?.message?.content?.trim()

  if (!reply) {
    throw new Error('Groq returned an empty response')
  }

  return reply
}
