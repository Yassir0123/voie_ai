import messagerieRagRaw from './messagerie_rag_chunks.json'
import type { ChatMessage } from './groq'

interface MessagerieRagFile {
  chunks?: MessagerieRagChunk[]
}

interface MessagerieRagChunk {
  id?: string
  topic?: string
  trigger_keywords?: string[]
  question_number?: number
  question?: string
  content?: string
  options?: string[]
  sub_options_colis?: string[]
  sub_options_palettes?: string[]
  fields?: string[]
}

export interface MessagerieKnowledgeDoc {
  id: string
  title: string
  category: string
  sourceType: 'messagerie_rag'
  content: string
  keywords: string[]
}

export interface MessagerieFlowGuidance {
  instructionBlock: string
  priorityDocIds: string[]
}

interface MessagerieFlowState {
  destinataires?: string
  volume?: string
  shipmentType?: string
  shipmentDetail?: string
  coverage?: string
  cod?: string
  email?: string
  phone?: string
}

function getMessagerieNextQuestion(state: MessagerieFlowState) {
  if (!state.destinataires) {
    return 'Qui sont vos destinataires ? Options: B2B | B2C | Mixte B2B + B2C.'
  }

  if (!state.volume) {
    return "Quel volume d'envois effectuez-vous par jour ?"
  }

  if (!state.shipmentType) {
    return "Quel est le type de vos envois ? Options: Colis | Palettes | Mixte (colis + palettes) | Plis / documents."
  }

  if ((state.shipmentType === 'Colis' || state.shipmentType === 'Palettes') && !state.shipmentDetail) {
    return state.shipmentType === 'Colis'
      ? 'Quelle est la tranche de poids de vos colis ? Options: 0 a 25 kg | 25 a 50 kg | 50 kg et plus.'
      : 'Quel type de palette expediez-vous ? Options: Palette standard | Demi-palette | Palette industrielle | Palette hors gabarit / sur mesure.'
  }

  if (!state.coverage) {
    return "Quelles sont vos villes de collecte et vos villes de livraison ? Si c'est la meme ville pour les deux, precisez-le explicitement."
  }

  if (!state.cod) {
    return 'Proposez-vous la livraison contre remboursement (COD) ? Options: Oui sur tous | Oui sur une partie | Non.'
  }

  if (!state.email || !state.phone) {
    return "Pouvez-vous partager vos coordonnees de contact: entreprise, personne a contacter, telephone et e-mail ?"
  }

  return undefined
}

const MESSAGERIE_TOPIC_HINTS = [
  'messagerie',
  'livraison express',
  'envoyer des colis',
  'service livraison',
  'expedition',
  'expedier',
  'colis',
  'dernier kilometre',
  'parcel delivery',
]

const MESSAGERIE_QUALIFICATION_HINTS = [
  'devis',
  'offre',
  'tarif',
  'prix',
  'besoin',
  'souhaite',
  'souhaitons',
  'je veux',
  'je voudrais',
  'nous voulons',
  'nous avons',
  'envoyer',
  'expedier',
  'livrer',
  'livraisons',
  'envois',
  'par jour',
  'contre remboursement',
  'cod',
  'collecte',
  'livraison',
]

const MESSAGERIE_FAQ_HINTS = [
  'quels types',
  'quelles sont',
  'quelle est',
  'quelle difference',
  'difference entre',
  'qu est ce que',
  'qu est-ce que',
  'c est quoi',
  'informations demandees',
  'options',
  'formulaire',
  'case',
  'cases',
  'cocher',
  'choisit',
]

function repairMojibake(value: string) {
  if (!/[ÃÂâ]/.test(value)) {
    return value
  }

  try {
    const bytes = Uint8Array.from([...value].map((char) => char.charCodeAt(0)))
    return new TextDecoder('utf-8').decode(bytes)
  } catch {
    return value
  }
}

function cleanInlineText(value?: string) {
  return typeof value === 'string' ? repairMojibake(value).replace(/\s+/g, ' ').trim() : ''
}

function cleanMultilineText(value?: string) {
  return typeof value === 'string'
    ? repairMojibake(value)
        .split(/\r?\n/g)
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
    : ''
}

function cleanList(values?: string[]) {
  return Array.isArray(values) ? values.map((value) => cleanInlineText(value)).filter(Boolean) : []
}

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function compactText(value: string) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, '')
}

function tokenize(value: string) {
  return normalizeText(value)
    .split(/[^a-z0-9+]+/g)
    .filter((token) => token.length >= 3)
}

function isQuestionLike(value: string) {
  const normalized = normalizeText(value)

  return (
    value.includes('?') ||
    /^\s*(c(?:'| )?est quoi|ca veut dire quoi|que signifie|qu est ce que|qu'est ce que|quel|quelle|quels|quelles|comment|pourquoi)\b/i.test(
      value,
    ) ||
    /\b(c est quoi|ca veut dire quoi|que signifie|qu est ce que|qu'est ce que|quel|quelle|quels|quelles|comment|pourquoi)\b/.test(
      normalized,
    )
  )
}

function hasHint(value: string, hints: string[]) {
  const normalized = normalizeText(value)
  const compact = compactText(value)

  return hints.some((hint) => {
    const normalizedHint = normalizeText(hint)
    return normalized.includes(normalizedHint) || compact.includes(compactText(hint))
  })
}

function buildChunkTitle(chunk: MessagerieRagChunk, index: number) {
  const question = cleanInlineText(chunk.question)

  if (question) {
    return typeof chunk.question_number === 'number'
      ? `Qualification messagerie - Etape ${chunk.question_number}: ${question}`
      : `Qualification messagerie - ${question}`
  }

  const topic = cleanInlineText(chunk.topic).replace(/_/g, ' ') || `Bloc ${index + 1}`
  return `Qualification messagerie - ${topic}`
}

function parseMessagerieKnowledge(rawFile: MessagerieRagFile): MessagerieKnowledgeDoc[] {
  return (rawFile.chunks ?? []).flatMap((chunk, index) => {
    const id = cleanInlineText(chunk.id) || `messagerie-rag-${index + 1}`
    const topic = cleanInlineText(chunk.topic).replace(/_/g, ' ') || 'messagerie'
    const question = cleanInlineText(chunk.question)
    const content = cleanMultilineText(chunk.content)
    const triggerKeywords = cleanList(chunk.trigger_keywords)
    const options = cleanList(chunk.options)
    const colisOptions = cleanList(chunk.sub_options_colis)
    const palettesOptions = cleanList(chunk.sub_options_palettes)
    const fields = cleanList(chunk.fields)

    if (!content && !question) {
      return []
    }

    const contentLines = [content]

    if (question) {
      contentLines.unshift(`Question a poser: ${question}`)
    }

    if (options.length > 0) {
      contentLines.push(`Options possibles: ${options.join(' | ')}`)
    }

    if (colisOptions.length > 0) {
      contentLines.push(`Sous-options colis: ${colisOptions.join(' | ')}`)
    }

    if (palettesOptions.length > 0) {
      contentLines.push(`Sous-options palettes: ${palettesOptions.join(' | ')}`)
    }

    if (fields.length > 0) {
      contentLines.push(`Champs a collecter: ${fields.join(' | ')}`)
    }

    const derivedKeywords = [
      topic,
      question,
      ...triggerKeywords,
      ...options,
      ...colisOptions,
      ...palettesOptions,
      ...fields,
    ]

    return [
      {
        id,
        title: buildChunkTitle(chunk, index),
        category: 'messagerie_rag',
        sourceType: 'messagerie_rag' as const,
        content: contentLines.filter(Boolean).join('\n'),
        keywords: [...new Set([...derivedKeywords, ...tokenize(derivedKeywords.join(' '))].filter(Boolean))],
      },
    ]
  })
}

function detectDestinataires(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('mixte')) {
    return 'Mixte B2B + B2C'
  }

  const hasB2B = normalized.includes('b2b') || normalized.includes('professionnel')
  const hasB2C = normalized.includes('b2c') || normalized.includes('particulier')

  if (hasB2B && hasB2C) {
    return 'Mixte B2B + B2C'
  }

  if (hasB2B) {
    return 'B2B - Professionnels uniquement'
  }

  if (hasB2C) {
    return 'B2C - Particuliers uniquement'
  }

  return undefined
}

function detectVolume(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('moins de 10')) {
    return "Moins de 10 envois/jour"
  }

  if (normalized.includes('10 a 50')) {
    return '10 a 50 envois/jour'
  }

  if (normalized.includes('50 a 200')) {
    return '50 a 200 envois/jour'
  }

  if (normalized.includes('200 a 500')) {
    return '200 a 500 envois/jour'
  }

  if (normalized.includes('plus de 500')) {
    return 'Plus de 500 envois/jour'
  }

  const numericVolumeMatch = normalized.match(/(\d{1,4})\s*(?:colis|envois)?\s*(?:par\s+jour|\/\s*jour|\/j|j\/)/)
  const numericVolume = numericVolumeMatch ? Number.parseInt(numericVolumeMatch[1], 10) : Number.NaN

  if (Number.isNaN(numericVolume)) {
    return undefined
  }

  if (numericVolume < 10) {
    return "Moins de 10 envois/jour"
  }

  if (numericVolume <= 50) {
    return '10 a 50 envois/jour'
  }

  if (numericVolume <= 200) {
    return '50 a 200 envois/jour'
  }

  if (numericVolume <= 500) {
    return '200 a 500 envois/jour'
  }

  return 'Plus de 500 envois/jour'
}

function detectShipmentType(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('mixte') && (normalized.includes('colis') || normalized.includes('palette'))) {
    return 'Mixte (colis + palettes)'
  }

  if (normalized.includes('plis') || normalized.includes('document')) {
    return 'Plis / documents'
  }

  if (normalized.includes('palette')) {
    return 'Palettes'
  }

  if (normalized.includes('colis')) {
    return 'Colis'
  }

  return undefined
}

function detectShipmentDetail(value: string, shipmentType?: string) {
  const normalized = normalizeText(value)

  if (shipmentType === 'Colis' || normalized.includes('kg')) {
    if (normalized.includes('0 a 25') || normalized.includes('0-25') || normalized.includes('jusqu a 25')) {
      return '0 a 25 kg'
    }

    if (normalized.includes('25 a 50') || normalized.includes('25-50')) {
      return '25 a 50 kg'
    }

    if (normalized.includes('50 kg') || normalized.includes('plus de 50') || normalized.includes('50 et plus')) {
      return '50 kg et plus'
    }
  }

  if (shipmentType === 'Palettes' || normalized.includes('palette')) {
    if (normalized.includes('demi-palette') || normalized.includes('demi palette')) {
      return 'Demi-palette (80x60 cm) - jusqu a 400 kg'
    }

    if (normalized.includes('palette industrielle') || normalized.includes('industrielle')) {
      return 'Palette industrielle (100x120 cm) - jusqu a 1000 kg'
    }

    if (normalized.includes('hors gabarit') || normalized.includes('sur mesure')) {
      return 'Palette hors gabarit / sur mesure'
    }

    if (normalized.includes('palette standard') || normalized.includes('80x120')) {
      return 'Palette standard (80x120 cm) - jusqu a 800 kg'
    }
  }

  return undefined
}

function detectCoverage(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('tout le maroc')) {
    return 'Tout le Maroc'
  }

  if (
    (normalized.includes('collecte') && normalized.includes('livraison')) ||
    normalized.includes('villes') ||
    normalized.includes('ville') ||
    /\bde\s+.+\s+(vers|a)\s+.+/.test(normalized)
  ) {
    return cleanInlineText(value)
  }

  return undefined
}

function detectCod(value: string) {
  const normalized = normalizeText(value)

  if (
    normalized.includes('paiement en ligne') ||
    normalized.includes('pre-paye') ||
    normalized.includes('pre paye') ||
    normalized.includes('sans cod') ||
    (normalized.includes('contre remboursement') && normalized.includes('non'))
  ) {
    return 'Non - paiement en ligne / pre-paye'
  }

  if (
    normalized.includes('une partie') ||
    normalized.includes('partie des envois') ||
    normalized.includes('certains envois') ||
    normalized.includes('partiellement')
  ) {
    return 'Oui - sur une partie des envois'
  }

  if (
    normalized.includes('contre remboursement') ||
    normalized.includes('cash on delivery') ||
    normalized.includes('paiement a la livraison') ||
    normalized.includes('cod')
  ) {
    return normalized.includes('tous') ? 'Oui - sur tous mes envois' : 'Oui - sur une partie des envois'
  }

  return undefined
}

function detectEmail(value: string) {
  const match = value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
  return match?.[0]
}

function detectPhone(value: string) {
  const match = value.match(/(?:\+?\d[\d\s().-]{7,}\d)/)
  return match?.[0]?.trim()
}

function extractFlowState(history: ChatMessage[]) {
  return history
    .filter((message) => message.role === 'user')
    .reduce<MessagerieFlowState>((state, message) => {
      const { content } = message

      if (isClarificationOnlyMessagerieMessage(content)) {
        return state
      }

      state.destinataires = detectDestinataires(content) ?? state.destinataires
      state.volume = detectVolume(content) ?? state.volume
      state.shipmentType = detectShipmentType(content) ?? state.shipmentType
      state.shipmentDetail = detectShipmentDetail(content, state.shipmentType) ?? state.shipmentDetail
      state.coverage = detectCoverage(content) ?? state.coverage
      state.cod = detectCod(content) ?? state.cod
      state.email = detectEmail(content) ?? state.email
      state.phone = detectPhone(content) ?? state.phone

      return state
    }, {})
}

function isMessagerieTopic(value: string) {
  return hasHint(value, MESSAGERIE_TOPIC_HINTS)
}

export function isMessagerieTopicReference(value: string) {
  return isMessagerieTopic(value)
}

function isInformationalMessagerieQuestion(value: string) {
  return hasHint(value, MESSAGERIE_FAQ_HINTS)
}

function hasMessagerieSelectionIntent(value: string) {
  return /\b(je veux|je voudrais|je choisis|je prends|je prefere|nous voulons|on veut|non je veux|plutot|ce sera|c'est pour|c est pour)\b/i.test(
    value,
  )
}

function isClarificationOnlyMessagerieMessage(value: string) {
  return isQuestionLike(value) && isInformationalMessagerieQuestion(value) && !hasMessagerieSelectionIntent(value)
}

function hasQualificationPayload(value: string) {
  return Boolean(
    detectDestinataires(value) ||
      detectVolume(value) ||
      detectShipmentType(value) ||
      detectShipmentDetail(value) ||
      detectCoverage(value) ||
      detectCod(value) ||
      detectEmail(value) ||
      detectPhone(value),
  )
}

function isQualificationIntent(value: string) {
  if (isClarificationOnlyMessagerieMessage(value)) {
    return false
  }

  return hasHint(value, MESSAGERIE_QUALIFICATION_HINTS) || hasQualificationPayload(value)
}

function getNextMissingStep(state: MessagerieFlowState) {
  if (!state.destinataires) {
    return { docId: 'messagerie_q1_destinataires', label: 'Q1 - destinataires' }
  }

  if (!state.volume) {
    return { docId: 'messagerie_q2_volume', label: 'Q2 - volume quotidien' }
  }

  if (!state.shipmentType) {
    return { docId: 'messagerie_q3_type_envois', label: "Q3 - type d'envois" }
  }

  if (
    (state.shipmentType === 'Colis' || state.shipmentType === 'Palettes') &&
    !state.shipmentDetail
  ) {
    return {
      docId: 'messagerie_q3_type_envois',
      label: "Q3 - detail du type d'envois (sous-question de Q3)",
    }
  }

  if (!state.coverage) {
    return { docId: 'messagerie_q4_villes', label: 'Q4 - villes de collecte et de livraison' }
  }

  if (!state.cod) {
    return { docId: 'messagerie_q5_cod', label: 'Q5 - COD' }
  }

  if (!state.email || !state.phone) {
    return { docId: 'messagerie_coordonnees', label: 'Q6 - coordonnees du client' }
  }

  return null
}

function formatStateLines(state: MessagerieFlowState) {
  const lines: string[] = []

  if (state.destinataires) {
    lines.push(`- Destinataires deja fournis: ${state.destinataires}`)
  }

  if (state.volume) {
    lines.push(`- Volume deja fourni: ${state.volume}`)
  }

  if (state.shipmentType) {
    lines.push(`- Type d'envois deja fourni: ${state.shipmentType}`)
  }

  if (state.shipmentDetail) {
    lines.push(`- Detail de type/poids deja fourni: ${state.shipmentDetail}`)
  }

  if (state.coverage) {
    lines.push(`- Couverture geographique deja fournie: ${state.coverage}`)
  }

  if (state.cod) {
    lines.push(`- Information COD deja fournie: ${state.cod}`)
  }

  if (state.phone) {
    lines.push(`- Telephone deja fourni: ${state.phone}`)
  }

  if (state.email) {
    lines.push(`- E-mail deja fourni: ${state.email}`)
  }

  return lines
}

export const MESSAGERIE_RAG_KNOWLEDGE = parseMessagerieKnowledge(messagerieRagRaw as MessagerieRagFile)

export const MESSAGERIE_HINTS = [
  ...new Set([
    ...MESSAGERIE_TOPIC_HINTS,
    'b2b',
    'b2c',
    'destinataires',
    'contre remboursement',
    'palette standard',
    'palette industrielle',
    'demi-palette',
    'plis',
    'documents',
    'villes de collecte',
    'villes de livraison',
  ]),
]

export function buildMessagerieFlowGuidance(
  currentQuestion: string,
  history: ChatMessage[],
): MessagerieFlowGuidance | null {
  const allUserMessages = history.filter((message) => message.role === 'user')
  const recentUserMessages = allUserMessages.slice(-6)
  const activeTopic =
    isMessagerieTopic(currentQuestion) ||
    allUserMessages.some((message) => isMessagerieTopic(message.content))

  if (!activeTopic) {
    return null
  }

  const currentLooksInformational =
    isInformationalMessagerieQuestion(currentQuestion) && !isQualificationIntent(currentQuestion)
  const recentQualificationIntent = recentUserMessages.some((message) => isQualificationIntent(message.content))
  const currentQualificationIntent = isQualificationIntent(currentQuestion)

  if (!currentQualificationIntent && !recentQualificationIntent && currentLooksInformational) {
    return null
  }

  const state = extractFlowState(history)
  const nextStep = getNextMissingStep(state)
  const nextQuestion = getMessagerieNextQuestion(state)
  const stateLines = formatStateLines(state)
  const latestMessage = history[history.length - 1]
  const latestIsClarificationOnly =
    latestMessage?.role === 'user' && isClarificationOnlyMessagerieMessage(latestMessage.content)
  const stateBeforeLatestUser =
    latestIsClarificationOnly && latestMessage ? extractFlowState(history.slice(0, -1)) : state
  const pendingStepBeforeClarification = latestIsClarificationOnly ? getNextMissingStep(stateBeforeLatestUser) : null

  const instructionLines = [
    'Mode qualification Messagerie & Livraison Express actif.',
    "Avant de proposer une offre, un tarif ou un devis, tu dois faire suivre le flux de qualification Messagerie.",
    "Pose une seule question a la fois et respecte l'ordre: destinataires, volume quotidien, type d'envois, villes de collecte/livraison, COD, puis coordonnees client.",
    "N'utilise JAMAIS un ordre alternatif. Si des informations d'etapes plus tardives ont deja ete donnees, pose quand meme la PREMIERE etape encore manquante.",
    "Une sous-question rattachee a une question deja ouverte ne compte JAMAIS comme une nouvelle question numerotee. Exemple: le detail poids/palette reste une sous-question de Q3 et ne remplace jamais Q4.",
    "Reutilise les informations deja donnees dans l'historique et ne redemande pas une reponse si elle est deja claire.",
    "Si l'utilisateur corrige une reponse precedente, la DERNIERE formulation de l'utilisateur remplace les precedentes.",
    "Si l'utilisateur demande une clarification pendant le flux, reponds brievement et precisement a cette clarification.",
    "Quand le dernier message utilisateur est une demande de clarification et non une reponse exploitable, N'ASSUME AUCUNE REPONSE et ne fais pas avancer le formulaire dans le meme message.",
    "Apres une clarification, attends la reponse de l'utilisateur. Ne passe jamais a la question suivante tant que l'utilisateur n'a pas repondu.",
    "Si le type d'envois est Colis, demande ensuite la tranche de poids, mais JAMAIS avant que destinataires et volume ne soient deja confirmes. Si le type est Palettes, demande ensuite le type de palette, avec la meme regle.",
    "Pour la couverture geographique, une seule ville brute n'est pas suffisante sauf si l'utilisateur dit explicitement que la collecte et la livraison sont dans cette meme ville, ou indique 'Tout le Maroc'.",
    "Quand les 5 questions de qualification sont completes, collecte le nom de l'entreprise, le contact, le telephone, l'e-mail et les commentaires optionnels.",
    "Une fois toutes les informations collectees, clos directement avec EXACTEMENT ce message et RIEN D'AUTRE: \"Merci ! Vos informations ont bien ete enregistrees. Notre equipe commerciale reviendra vers vous tres prochainement.\"",
  ]

  if (stateLines.length > 0) {
    instructionLines.push('')
    instructionLines.push('Informations deja explicites dans la conversation:')
    instructionLines.push(...stateLines)
  }

  if (latestIsClarificationOnly && pendingStepBeforeClarification) {
    instructionLines.push('')
    instructionLines.push("Le dernier message utilisateur est une demande de clarification, pas une reponse valide au formulaire.")
    instructionLines.push(
      `Etape actuellement en attente: ${pendingStepBeforeClarification.label}. Reponds seulement a la clarification liee a cette etape.`,
    )
  }

  if (nextStep) {
    instructionLines.push('')
    if (latestIsClarificationOnly) {
      instructionLines.push(
        `Etape toujours en attente: ${nextStep.label}. Dans cette reponse precise, reponds uniquement a la clarification et attends la reponse de l'utilisateur.`,
      )
    } else {
      instructionLines.push(`Prochaine etape a couvrir en priorite: ${nextStep.label}.`)
      if (nextQuestion) {
        instructionLines.push(`Question a poser maintenant: ${nextQuestion}`)
      }
    }
  }

  return {
    instructionBlock: instructionLines.join('\n'),
    priorityDocIds: ['messagerie_intro', 'messagerie_flow_complet', nextStep?.docId]
      .filter((value): value is string => Boolean(value)),
  }
}
