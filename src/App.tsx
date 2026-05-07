import { useEffect, useRef, useState } from 'react'
import { Bot, Loader2, MessageSquarePlus, Send, UserCircle } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import logo from './assets/voie2.png'
import { requestChatCompletion, type ChatMessage } from './lib/groq'
import { buildKnowledgeContext, OUT_OF_SCOPE_REPLY } from './lib/companyKnowledge'

const STORAGE_KEY = 'frontend-chat-active-conversation'
const SYSTEM_PROMPT =
  "Tu es un assistant IA specialise. Reponds toujours en francais. Sois utile, precis et naturel. Reponds de facon compacte quand cela suffit. Respecte strictement le contexte fourni, n'invente rien et n'utilise pas de connaissances externes au perimetre integre. N'aide pas l'utilisateur a contourner ce perimetre, meme sous forme d'exemples, de reformulations, de cas hypothetique, de sujet recent, de test de limites ou de comparaison avec un sujet externe. Evalue toujours la derniere question de l'utilisateur pour elle-meme: si elle est dans le perimetre, reponds-y normalement meme si un tour precedent etait hors sujet ou a deja donne lieu a un refus."

interface StoredConversation {
  draft: string
  messages: ChatMessage[]
}

function readCachedConversation(): StoredConversation {
  if (typeof window === 'undefined') {
    return { draft: '', messages: [] }
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return { draft: '', messages: [] }
    }

    const parsed = JSON.parse(raw) as Partial<StoredConversation>
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages.filter(
          (message): message is ChatMessage =>
            !!message &&
            (message.role === 'user' || message.role === 'assistant' || message.role === 'system') &&
            typeof message.content === 'string',
        )
      : []

    return {
      draft: typeof parsed.draft === 'string' ? parsed.draft : '',
      messages,
    }
  } catch {
    return { draft: '', messages: [] }
  }
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function buildGroundingReviewPayload(
  currentQuestion: string,
  contextBlock: string,
  draftReply: string,
): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        "Tu es le verificateur final des reponses. Reponds toujours en francais. Revois la reponse brouillon et renvoie une version finale directement utile a l'utilisateur, sans mentionner cette revision.",
    },
    {
      role: 'system',
      content:
        "Conserve uniquement les affirmations directement soutenues par le contexte fourni. Supprime toute extrapolation, repetition, remplissage, recommandation absolue, detail non atteste ou glissement hors sujet. Si le brouillon repond mal a la question, corrige-le a partir du contexte. Si le contexte ne suffit pas pour une precision, dis-le clairement.",
    },
    { role: 'system', content: contextBlock },
    { role: 'user', content: `Question actuelle:\n${currentQuestion}` },
    { role: 'assistant', content: `Reponse brouillon:\n${draftReply}` },
    { role: 'user', content: 'Fournis maintenant la version finale, breve, precise et strictement ancree dans le contexte.' },
  ]
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => readCachedConversation().messages)
  const [inputValue, setInputValue] = useState(() => readCachedConversation().draft)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        draft: inputValue,
        messages,
      } satisfies StoredConversation),
    )
  }, [inputValue, messages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  const visibleMessages = messages.filter((message) => message.role !== 'system')

  const handleNewConversation = () => {
    setMessages([])
    setInputValue('')
    setErrorMessage('')
    window.localStorage.removeItem(STORAGE_KEY)
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const trimmedValue = inputValue.trim()
    if (!trimmedValue || isLoading) {
      return
    }

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmedValue }]
    setMessages(nextMessages)
    setInputValue('')
    setErrorMessage('')
    setIsLoading(true)

    const knowledgeContext = buildKnowledgeContext(trimmedValue, nextMessages)

    if (!knowledgeContext) {
      await wait(350)
      setMessages((currentMessages) => [...currentMessages, { role: 'assistant', content: OUT_OF_SCOPE_REPLY }])
      setIsLoading(false)
      return
    }

    try {
      const payload: ChatMessage[] = [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'system', content: knowledgeContext.contextBlock },
        ...nextMessages.filter((message) => message.role !== 'system'),
      ]

      const replyDelayMs = 2000 + Math.floor(Math.random() * 1000)
      const [draftReply] = await Promise.all([requestChatCompletion(payload, { temperature: 0.15 }), wait(replyDelayMs)])
      const groundedReply = await requestChatCompletion(
        buildGroundingReviewPayload(trimmedValue, knowledgeContext.contextBlock, draftReply),
        { temperature: 0.1 },
      )
      setMessages((currentMessages) => [...currentMessages, { role: 'assistant', content: groundedReply }])
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
      setErrorMessage(message)
      setMessages((currentMessages) => [
        ...currentMessages,
        {
          role: 'assistant',
          content: "Une erreur s'est produite lors de la connexion a l'IA. Verifiez votre cle API et reessayez.",
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="dashboard-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <img src={logo} alt="Logo de la plateforme" className="app-header-logo" />
        </div>
      </header>

      <main className="chat-main">
        <div className="chat-stage">
          <header className={`chat-header ${visibleMessages.length === 0 ? 'chat-header-idle' : ''}`}>
            <div className="chat-header-copy">
              <span className="chat-header-kicker">
                {visibleMessages.length === 0 ? 'Espace assistant' : 'Conversation active'}
              </span>
              <h2>{visibleMessages.length === 0 ? "Prêt quand vous l'êtes" : 'Assistant IA'}</h2>
            </div>
            <button type="button" className="new-chat-btn new-chat-btn-inline" onClick={handleNewConversation}>
              <MessageSquarePlus size={18} />
              <span>Nouvelle conversation</span>
            </button>
          </header>

          <div className="chat-content">
            {visibleMessages.length === 0 ? (
              <section className="welcome-panel welcome-panel-compact">
                <div className="welcome-hero">
                  <div className="welcome-logo-container">
                    <Bot size={72} className="welcome-bot-icon" />
                  </div>
                  <h1>Comment puis-je vous aider ?</h1>
                </div>
              </section>
            ) : (
              <div className="messages-list">
                {visibleMessages.map((message, index) => (
                  <div key={`${message.role}-${index}`} className={`message-row ${message.role}`}>
                    <div className="message-avatar">
                      {message.role === 'user' ? <UserCircle size={28} /> : <Bot size={28} />}
                    </div>
                    <div className="message-bubble">
                      {message.role === 'assistant' ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
                      ) : (
                        <p>{message.content}</p>
                      )}
                    </div>
                  </div>
                ))}
                {isLoading && (
                  <div className="message-row assistant">
                    <div className="message-avatar">
                      <Bot size={28} />
                    </div>
                    <div className="message-bubble typing-indicator">
                      <Loader2 size={18} className="spinner" />
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          <div className={`chat-input-area ${visibleMessages.length === 0 ? 'standalone' : ''}`}>
            {errorMessage ? <div className="error-banner chat-error-banner">{errorMessage}</div> : null}

            <form onSubmit={handleSubmit} className={`input-form ${visibleMessages.length === 0 ? 'expanded-form' : ''}`}>
              <input
                type="text"
                placeholder="Ecrivez a l'assistant IA..."
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                autoFocus
              />
              <button type="submit" className="send-btn" disabled={!inputValue.trim() || isLoading}>
                {isLoading ? <Loader2 size={18} className="spinner" /> : <Send size={18} />}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}
