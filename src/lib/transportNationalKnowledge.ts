import transportNationalRagRaw from './transport_national_rag_chunks.json'
import type { ChatMessage } from './groq'

interface TransportNationalRagFile {
  chunks?: TransportNationalRagChunk[]
}

interface TransportNationalRagChunk {
  id?: string
  topic?: string
  trigger_keywords?: string[]
  question_number?: number
  question?: string
  content?: string
  options?: string[]
  sub_options_temperature?: string[]
  sub_options_systemes?: string[]
  fields?: string[]
  closing_message?: string
}

export interface TransportNationalKnowledgeDoc {
  id: string
  title: string
  category: string
  sourceType: 'transport_national_rag'
  content: string
  keywords: string[]
}

export interface TransportNationalFlowGuidance {
  instructionBlock: string
  priorityDocIds: string[]
}

interface TransportNationalFlowState {
  cargoType?: string
  loadFormat?: string
  tonnage?: string
  temperatureControlled?: string
  temperatureRange?: string
  cities?: string
  prestationType?: string
  frequency?: string
  siIntegration?: string
  siSystems?: string
  companyName?: string
  contactName?: string
  email?: string
  phone?: string
}

function getTransportNationalNextQuestion(state: TransportNationalFlowState) {
  if (!state.cargoType) {
    return 'Quel type de marchandise transportez-vous ?'
  }

  if (!state.loadFormat) {
    return 'Quel est le format de vos chargements ? Options: Palette | Vrac | UVC | Carton | Autre.'
  }

  if (!state.tonnage) {
    return 'Quel tonnage chargez-vous habituellement par camion ?'
  }

  if (!state.temperatureControlled) {
    return 'Vos marchandises necessitent-elles une temperature controlee ? Options: Oui | Non.'
  }

  if ((state.temperatureControlled ?? '').startsWith('Oui') && !state.temperatureRange) {
    return 'Quelle plage de temperature est requise ?'
  }

  if (!state.cities) {
    return "Quelles sont vos villes de chargement et de dechargement principales ? Si c'est la meme ville pour les deux, precisez-le explicitement."
  }

  if (!state.prestationType) {
    return 'Quel type de prestation souhaitez-vous ? Options: Trajet simple | Mise a disposition | Groupage (LTL) | Affretement (FTL) | Tournee multi-points | Autre.'
  }

  if (!state.frequency) {
    return "Quelle est votre frequence d'expedition par semaine ?"
  }

  if (!state.siIntegration) {
    return "Avez-vous besoin d'une integration avec votre systeme d'information ? Options: Oui | Non."
  }

  if (state.siIntegration === 'Oui' && !state.siSystems) {
    return 'Quels systemes doivent etre integres ? Options: ERP | EDI | TMS | WMS | Plateforme e-commerce | Marketplace.'
  }

  if (!state.companyName || !state.contactName || !state.phone || !state.email) {
    return "Pouvez-vous partager vos coordonnees de contact: entreprise, personne a contacter, telephone et e-mail ?"
  }

  return undefined
}

export const TRANSPORT_NATIONAL_TOPIC_HINTS = [
  'transport national',
  'transport routier nation',
  'transport routier national',
  'livraison nationale',
  'fret national',
  'transport marchandise maroc',
  'transport marchandises maroc',
  'semi-remorque',
  'semi remorque',
  'porteur',
  'affretement national',
  'groupage national',
  'translines',
  'lve translines',
]

const TRANSPORT_NATIONAL_QUALIFICATION_HINTS = [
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
  'camion',
  'tonnage',
  'semi-remorque',
  'porteur',
  'chargement',
  'dechargement',
  'affretement',
  'groupage national',
  'temperature controlee',
  'chaine du froid',
  'livraison nationale',
  'transport national',
]

const TRANSPORT_NATIONAL_FAQ_HINTS = [
  'quels types',
  'quelles sont',
  'quelle est',
  'quelle difference',
  'difference entre',
  'qu est ce que',
  'qu est-ce que',
  'c est quoi',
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
    .replace(/[̀-ͯ]/g, '')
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

function buildChunkTitle(chunk: TransportNationalRagChunk, index: number) {
  const question = cleanInlineText(chunk.question)
  if (question) {
    return typeof chunk.question_number === 'number'
      ? `Qualification transport national - Etape ${chunk.question_number}: ${question}`
      : `Qualification transport national - ${question}`
  }
  const topic = cleanInlineText(chunk.topic).replace(/_/g, ' ') || `Bloc ${index + 1}`
  return `Qualification transport national - ${topic}`
}

function parseTransportNationalKnowledge(rawFile: TransportNationalRagFile): TransportNationalKnowledgeDoc[] {
  return (rawFile.chunks ?? []).flatMap((chunk, index) => {
    const id = cleanInlineText(chunk.id) || `transport-national-rag-${index + 1}`
    const topic = cleanInlineText(chunk.topic).replace(/_/g, ' ') || 'transport national'
    const question = cleanInlineText(chunk.question)
    const content = cleanMultilineText(chunk.content)
    const triggerKeywords = cleanList(chunk.trigger_keywords)
    const options = cleanList(chunk.options)
    const temperatureOptions = cleanList(chunk.sub_options_temperature)
    const systemesOptions = cleanList(chunk.sub_options_systemes)
    const fields = cleanList(chunk.fields)
    const closingMessage = cleanInlineText(chunk.closing_message)

    if (!content && !question) return []

    const contentLines = [content]

    if (question) contentLines.unshift(`Question a poser: ${question}`)
    if (options.length > 0) contentLines.push(`Options possibles: ${options.join(' | ')}`)
    if (temperatureOptions.length > 0) contentLines.push(`Sous-options temperature: ${temperatureOptions.join(' | ')}`)
    if (systemesOptions.length > 0) contentLines.push(`Sous-options systemes SI: ${systemesOptions.join(' | ')}`)
    if (fields.length > 0) contentLines.push(`Champs a collecter: ${fields.join(' | ')}`)
    if (closingMessage) contentLines.push(`Cloture recommandee: ${closingMessage}`)

    const derivedKeywords = [
      topic, question, closingMessage,
      ...triggerKeywords, ...options, ...temperatureOptions, ...systemesOptions, ...fields,
    ]

    return [{
      id,
      title: buildChunkTitle(chunk, index),
      category: 'transport_national_rag',
      sourceType: 'transport_national_rag' as const,
      content: contentLines.filter(Boolean).join('\n'),
      keywords: [...new Set([...derivedKeywords, ...tokenize(derivedKeywords.join(' '))].filter(Boolean))],
    }]
  })
}

// ─── State detectors ────────────────────────────────────────────────────────

function detectCargoType(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('danger') || normalized.includes('adr') || normalized.includes('chimique')) {
    return 'Produits chimiques / Dangereux (ADR)'
  }
  if (normalized.includes('pharma') || normalized.includes('medical')) {
    return 'Produits pharmaceutiques'
  }
  if (normalized.includes('agro') || normalized.includes('alimentaire') || normalized.includes('food')) {
    return 'Produits agroalimentaires'
  }
  if (normalized.includes('matiere premiere') || normalized.includes('vrac') || normalized.includes('matiau') || normalized.includes('matieres premieres')) {
    return 'Matieres premieres / Vrac'
  }
  if (normalized.includes('construction') || normalized.includes('btp') || normalized.includes('beton')) {
    return 'Materiaux de construction'
  }
  if (normalized.includes('electronique') || normalized.includes('high tech') || normalized.includes('high-tech')) {
    return 'Electronique / High-Tech'
  }
  if (normalized.includes('textile') || normalized.includes('habillement')) {
    return 'Textile / Habillement'
  }
  if (normalized.includes('marchandise generale') || normalized.includes('marchandises generales') || normalized.includes('general')) {
    return 'Marchandises generales (non alimentaires)'
  }
  if (normalized.includes('autre')) {
    return 'Autre'
  }
  return undefined
}

function detectLoadFormat(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('uvc') || normalized.includes('unite de vente')) {
    return 'UVC (Unite de Vente Consommateur)'
  }
  if (normalized.includes('palette')) {
    return 'Palette'
  }
  if (normalized.includes('carton')) {
    return 'Carton'
  }
  if (normalized.includes('vrac')) {
    return 'Vrac'
  }
  if (normalized.includes('autre')) {
    return 'Autre'
  }
  return undefined
}

function detectTonnage(value: string) {
  const normalized = normalizeText(value)

  if (
    normalized.includes('40 t') ||
    normalized.includes('40t') ||
    normalized.includes('ftl') ||
    normalized.includes('pleine remorque') ||
    normalized.includes('charge complete')
  ) {
    return 'Charge complete 40 t (FTL — Pleine remorque)'
  }
  if (
    normalized.includes('20 t') ||
    normalized.includes('20t') ||
    normalized.includes('25 t') ||
    normalized.includes('semi') ||
    normalized.includes('semi-remorque partiel')
  ) {
    return '20 t a 26 t (Semi-remorque partiel)'
  }
  if (normalized.includes('10 t') || normalized.includes('10t') || normalized.includes('19 t') || normalized.includes('porteur grand')) {
    return '10 t a 19 t (Porteur grand)'
  }
  if (normalized.includes('3.5') || normalized.includes('3,5') || normalized.includes('10 t') || normalized.includes('porteur moyen')) {
    return '3,5 t a 10 t (Porteur moyen)'
  }
  if (
    normalized.includes('moins de 3') ||
    normalized.includes('fourgon') ||
    normalized.includes('vul') ||
    normalized.includes('utilitaire')
  ) {
    return 'Moins de 3,5 t (Fourgon / VUL)'
  }

  const tonMatch = normalized.match(/(\d+[\.,]?\d*)\s*(?:t\b|tonne|tonnes)/)
  if (tonMatch) {
    const tons = parseFloat(tonMatch[1].replace(',', '.'))
    if (tons >= 30) return 'Charge complete 40 t (FTL — Pleine remorque)'
    if (tons >= 20) return '20 t a 26 t (Semi-remorque partiel)'
    if (tons >= 10) return '10 t a 19 t (Porteur grand)'
    if (tons >= 3.5) return '3,5 t a 10 t (Porteur moyen)'
    return 'Moins de 3,5 t (Fourgon / VUL)'
  }

  return undefined
}

function detectTemperatureControlled(value: string) {
  const normalized = normalizeText(value)

  // Require explicit temperature context — standalone "non"/"oui" fire on too many other answers
  if (
    normalized.includes('temperature ambiante') ||
    normalized.includes('pas de temperature') ||
    normalized.includes('sans temperature') ||
    normalized.includes('pas besoin de froid') ||
    (normalized.includes('non') && (normalized.includes('temperature') || normalized.includes('froid')))
  ) {
    return 'Non — transport a temperature ambiante'
  }
  if (
    normalized.includes('temperature controlee') ||
    normalized.includes('chaine du froid') ||
    normalized.includes('frigorifique') ||
    normalized.includes('surgele') ||
    normalized.includes('reefer') ||
    (normalized.includes('oui') && (normalized.includes('temperature') || normalized.includes('froid')))
  ) {
    return 'Oui — temperature controlee'
  }
  return undefined
}

function detectTemperatureRange(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('surgele') || normalized.includes('-18') || normalized.includes('congele')) {
    return 'Surgele : -18°C et moins (produits congeles)'
  }
  if (normalized.includes('+15') || normalized.includes('15') && normalized.includes('+25') || normalized.includes('ambiant controle')) {
    return 'Ambiant controle : +15°C a +25°C (confiserie, cosmetiques)'
  }
  if (normalized.includes('+8') || normalized.includes('8') && normalized.includes('+15') || normalized.includes('frais etendu') || normalized.includes('fruit') || normalized.includes('legume')) {
    return 'Frais etendu : +8°C a +15°C (fruits, legumes)'
  }
  if (normalized.includes('+2') || normalized.includes('pharmaceutique') || normalized.includes('fleur') || normalized.includes('positif doux')) {
    return 'Positif doux : +2°C a +8°C (pharmaceutique, fleurs)'
  }
  if (normalized.includes('0') && (normalized.includes('+4') || normalized.includes('laitier') || normalized.includes('positif frais'))) {
    return 'Positif frais : 0°C a +4°C (produits frais, laitiers)'
  }
  return undefined
}

// Full prestation detection — use only when assistant was explicitly asking about prestation (Q6)
function detectPrestationType(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('tournee') || normalized.includes('multi-point') || normalized.includes('plusieurs client') || normalized.includes('plusieurs depot')) {
    return 'Tournee multi-points (plusieurs clients / depots)'
  }
  if (normalized.includes('affretement') || normalized.includes('ftl') || normalized.includes('camion complet')) {
    return 'Affretement (camion complet FTL)'
  }
  if (normalized.includes('groupage') || normalized.includes('ltl') || normalized.includes('chargement partiel')) {
    return 'Groupage (LTL — chargement partiel mutualise)'
  }
  if (normalized.includes('mise a disposition') || normalized.includes('mise à disposition') || normalized.includes('chauffeur a votre disposition')) {
    return 'Mise a disposition (camion + chauffeur a votre disposition)'
  }
  if (normalized.includes('trajet simple') || normalized.includes('trajet direct') || normalized.includes('point a point')) {
    return 'Trajet simple (chargement A → dechargement B)'
  }
  if (normalized.includes('autre')) {
    return 'Autre'
  }
  return undefined
}

// Safe prestation detection — excludes terms shared with Q3 tonnage options (ftl, groupage, camion complet)
// Used when there is no assistant context confirming Q6 was the active question
function detectPrestationSafe(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('tournee') || normalized.includes('multi-point') || normalized.includes('plusieurs client') || normalized.includes('plusieurs depot')) {
    return 'Tournee multi-points (plusieurs clients / depots)'
  }
  if (normalized.includes('mise a disposition') || normalized.includes('mise à disposition') || normalized.includes('chauffeur a votre disposition')) {
    return 'Mise a disposition (camion + chauffeur a votre disposition)'
  }
  if (normalized.includes('trajet simple') || normalized.includes('trajet direct') || normalized.includes('point a point')) {
    return 'Trajet simple (chargement A → dechargement B)'
  }
  // Deliberately exclude: ftl, camion complet, groupage, ltl — they also appear in Q3 tonnage answers
  return undefined
}

function detectFrequency(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('ponctuel') || normalized.includes('a la demande') || normalized.includes('occasionnel')) {
    return 'Ponctuel / a la demande'
  }
  if (normalized.includes('30') && normalized.includes('semaine')) {
    return '30 camions et plus / semaine'
  }
  if ((normalized.includes('10') || normalized.includes('30')) && normalized.includes('semaine')) {
    return '10 a 30 camions / semaine'
  }
  if ((normalized.includes('5') || normalized.includes('10')) && normalized.includes('semaine')) {
    return '5 a 10 camions / semaine'
  }
  if (normalized.includes('semaine') || normalized.includes('hebdomadaire')) {
    return '1 a 5 camions / semaine'
  }

  const numMatch = normalized.match(/(\d+)\s*(?:camion|voyage|rotation)/)
  if (numMatch) {
    const n = parseInt(numMatch[1], 10)
    if (n >= 30) return '30 camions et plus / semaine'
    if (n >= 10) return '10 a 30 camions / semaine'
    if (n >= 5) return '5 a 10 camions / semaine'
    return '1 a 5 camions / semaine'
  }

  return undefined
}

function detectSiIntegration(value: string) {
  const normalized = normalizeText(value)

  if (
    normalized.includes('non') ||
    normalized.includes('pas de besoin') ||
    normalized.includes('pas d integration') ||
    normalized.includes('sans integration')
  ) {
    return 'Non — pas de besoin d integration'
  }
  if (
    normalized.includes('oui') ||
    normalized.includes('erp') ||
    normalized.includes('edi') ||
    normalized.includes('tms') ||
    normalized.includes('wms') ||
    normalized.includes('shopify') ||
    normalized.includes('woocommerce') ||
    normalized.includes('magento') ||
    normalized.includes('jumia') ||
    normalized.includes('amazon') ||
    normalized.includes('noon') ||
    normalized.includes('integration') ||
    normalized.includes('systeme')
  ) {
    return 'Oui'
  }
  return undefined
}

function detectSiSystems(value: string) {
  const normalized = normalizeText(value)
  const systems: string[] = []

  if (normalized.includes('erp') || normalized.includes('sap') || normalized.includes('oracle') || normalized.includes('dynamics') || normalized.includes('sage')) {
    systems.push('ERP')
  }
  if (normalized.includes('edi')) {
    systems.push('EDI')
  }
  if (normalized.includes('tms')) {
    systems.push('TMS')
  }
  if (normalized.includes('wms')) {
    systems.push('WMS')
  }
  if (normalized.includes('shopify') || normalized.includes('woocommerce') || normalized.includes('magento') || normalized.includes('e-commerce') || normalized.includes('ecommerce')) {
    systems.push('E-commerce')
  }
  if (normalized.includes('jumia') || normalized.includes('amazon') || normalized.includes('noon') || normalized.includes('marketplace')) {
    systems.push('Marketplace')
  }

  return systems.length > 0 ? systems.join(', ') : undefined
}

function detectEmail(value: string) {
  const match = value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
  return match?.[0]
}

function detectPhone(value: string) {
  const match = value.match(/(?:\+?\d[\d\s().-]{7,}\d)/)
  return match?.[0]?.trim()
}

function extractUnnamedContactParts(value: string) {
  const email = detectEmail(value)
  const phone = detectPhone(value)
  return value
    .split(/[\n,;|]+/g)
    .map((part) => cleanInlineText(part))
    .filter(Boolean)
    .filter((part) => part !== email && part !== phone)
    .filter((part) => !(email && part.includes(email)))
    .filter((part) => !(phone && part.includes(phone)))
}

function detectCompanyName(value: string) {
  const explicitMatch = value.match(/(?:entreprise|societe|company|organisation)\s*[:\-]?\s*([^\n,;|]+)/i)
  if (explicitMatch?.[1]) return cleanInlineText(explicitMatch[1])
  if (!detectEmail(value) && !detectPhone(value)) return undefined
  const parts = extractUnnamedContactParts(value)
  // Exclude parts that start with person/contact labels — those are the contact name, not the company
  const personLabelRe = /^(?:nom|prenom|contact|personne|titre|poste|role|m\.|mr|mme|mlle)\s*[:\-]/i
  const companyPart = parts.find((p) => !personLabelRe.test(p))
  return companyPart ?? undefined
}

function detectContactName(value: string) {
  const explicitMatch = value.match(/(?:personne a contacter|contact|nom)\s*[:\-]?\s*([^\n,;|]+)/i)
  if (explicitMatch?.[1]) return cleanInlineText(explicitMatch[1])
  if (!detectEmail(value) && !detectPhone(value)) return undefined
  const parts = extractUnnamedContactParts(value)
  return parts.length >= 2 ? parts[1] : undefined
}

function extractTransportNationalCitiesAnswer(value: string): string | undefined {
  const cleaned = cleanInlineText(value)
  if (!cleaned) return undefined

  const normalized = normalizeText(cleaned)

  if (normalized.includes('tout le maroc')) {
    return 'Tout le Maroc'
  }

  if (
    /\b(?:de|depuis)\s+.+\s+(?:vers|a)\s+.+/.test(normalized) ||
    (normalized.includes('chargement') && normalized.includes('dechargement')) ||
    normalized.includes('meme ville') ||
    normalized.includes('les deux')
  ) {
    return cleaned
  }

  return undefined
}

function assistantWasAskingAbout(keyword: string, history: ChatMessage[], userIndex: number): boolean {
  const prevAssistant = history.slice(0, userIndex).filter((m) => m.role === 'assistant').slice(-1)[0]
  if (!prevAssistant) return false
  return normalizeText(prevAssistant.content).includes(normalizeText(keyword))
}

function extractFlowState(history: ChatMessage[]): TransportNationalFlowState {
  const state: TransportNationalFlowState = {}

  for (let i = 0; i < history.length; i++) {
    const message = history[i]
    if (message.role !== 'user') continue

    const { content } = message
    if (isClarificationOnlyTransportNationalMessage(content)) continue

    // Q1 — always detect (intent message, no assistant question precedes it)
    state.cargoType = detectCargoType(content) ?? state.cargoType

    // Q2 — only detect format when assistant asked about format/conditionnement
    // Guard prevents "vrac" from Q1 cargo answer falsely setting loadFormat
    if (assistantWasAskingAbout('format', history, i) || assistantWasAskingAbout('conditionne', history, i)) {
      state.loadFormat = detectLoadFormat(content) ?? state.loadFormat
    }

    // Q3 — only detect tonnage when assistant asked about tonnage/camion
    if (
      assistantWasAskingAbout('tonnage', history, i) ||
      assistantWasAskingAbout('tonnes', history, i) ||
      assistantWasAskingAbout('chargez', history, i)
    ) {
      state.tonnage = detectTonnage(content) ?? state.tonnage
    }

    // Q4 main — only detect when assistant asked about temperature
    // Guard prevents "non" from "non alimentaires" (Q1) or bare "oui" from triggering this
    if (
      assistantWasAskingAbout('temperature', history, i) ||
      assistantWasAskingAbout('froid', history, i) ||
      assistantWasAskingAbout('controlee', history, i)
    ) {
      state.temperatureControlled = detectTemperatureControlled(content) ?? state.temperatureControlled
    }

    // Q4 sub — only detect temperature range when Q4 sub-question context is active
    if (
      state.temperatureControlled === 'Oui — temperature controlee' &&
      assistantWasAskingAbout('plage', history, i)
    ) {
      state.temperatureRange = detectTemperatureRange(content) ?? state.temperatureRange
    }

    // Q5 — cities: use "dechargement" (unique to Q5 question) NOT "chargement" (also in Q2 question)
    if (!state.cities && assistantWasAskingAbout('dechargement', history, i)) {
      state.cities = extractTransportNationalCitiesAnswer(content) ?? state.cities
    }

    // Q6 — prestation: use full detection when assistant asked about prestation,
    // otherwise use safe-only detection (excludes ftl/groupage/camion complet shared with Q3)
    if (assistantWasAskingAbout('prestation', history, i)) {
      state.prestationType = detectPrestationType(content) ?? state.prestationType
    } else {
      state.prestationType = detectPrestationSafe(content) ?? state.prestationType
    }

    // Q7 — frequency: only when assistant asked about frequence/semaine
    if (assistantWasAskingAbout('frequence', history, i) || assistantWasAskingAbout('semaine', history, i)) {
      state.frequency = detectFrequency(content) ?? state.frequency
    }

    // Q8 — SI: only when assistant asked about integration/systeme
    if (
      assistantWasAskingAbout('integration', history, i) ||
      assistantWasAskingAbout('systeme', history, i) ||
      assistantWasAskingAbout("information", history, i)
    ) {
      state.siIntegration = detectSiIntegration(content) ?? state.siIntegration
      if (state.siIntegration === 'Oui') {
        state.siSystems = detectSiSystems(content) ?? state.siSystems
      }
    }

    // Contact info — always detect (phone/email patterns are unambiguous)
    state.companyName = detectCompanyName(content) ?? state.companyName
    state.contactName = detectContactName(content) ?? state.contactName
    state.email = detectEmail(content) ?? state.email
    state.phone = detectPhone(content) ?? state.phone
  }

  return state
}

// ─── Topic helpers ───────────────────────────────────────────────────────────

function isTransportNationalTopic(value: string) {
  return hasHint(value, TRANSPORT_NATIONAL_TOPIC_HINTS)
}

export function isTransportNationalTopicReference(value: string) {
  return isTransportNationalTopic(value)
}

function isInformationalTransportNationalQuestion(value: string) {
  return hasHint(value, TRANSPORT_NATIONAL_FAQ_HINTS)
}

function hasTransportNationalSelectionIntent(value: string) {
  return /\b(je veux|je voudrais|je choisis|je prends|je prefere|nous voulons|on veut|non je veux|plutot|ce sera|c'est pour|c est pour)\b/i.test(
    value,
  )
}

function isClarificationOnlyTransportNationalMessage(value: string) {
  return (
    isQuestionLike(value) &&
    isInformationalTransportNationalQuestion(value) &&
    !hasTransportNationalSelectionIntent(value)
  )
}

function hasQualificationPayload(value: string) {
  return Boolean(
    detectCargoType(value) ||
      detectLoadFormat(value) ||
      detectTonnage(value) ||
      detectTemperatureControlled(value) ||
      detectPrestationType(value) ||
      detectFrequency(value) ||
      detectSiIntegration(value) ||
      detectEmail(value) ||
      detectPhone(value),
  )
}

function isQualificationIntent(value: string) {
  if (isClarificationOnlyTransportNationalMessage(value)) {
    return false
  }

  return hasHint(value, TRANSPORT_NATIONAL_QUALIFICATION_HINTS) || hasQualificationPayload(value)
}

// ─── Flow state helpers ───────────────────────────────────────────────────────

function getNextMissingStep(state: TransportNationalFlowState) {
  if (!state.cargoType) {
    return { docId: 'transport_national_q1_marchandise', label: 'Q1 - type de marchandise' }
  }
  if (!state.loadFormat) {
    return { docId: 'transport_national_q2_format', label: 'Q2 - format des chargements' }
  }
  if (!state.tonnage) {
    return { docId: 'transport_national_q3_tonnage', label: 'Q3 - tonnage par camion' }
  }
  if (!state.temperatureControlled) {
    return { docId: 'transport_national_q4_temperature', label: 'Q4 - temperature controlee' }
  }
  if (state.temperatureControlled === 'Oui — temperature controlee' && !state.temperatureRange) {
    return { docId: 'transport_national_q4_temperature', label: 'Q4 - plage de temperature' }
  }
  if (!state.cities) {
    return { docId: 'transport_national_q5_villes', label: 'Q5 - villes de chargement et dechargement' }
  }
  if (!state.prestationType) {
    return { docId: 'transport_national_q6_prestation', label: 'Q6 - type de prestation' }
  }
  if (!state.frequency) {
    return { docId: 'transport_national_q7_frequence', label: 'Q7 - frequence hebdomadaire' }
  }
  if (!state.siIntegration) {
    return { docId: 'transport_national_q8_integration_si', label: "Q8 - integration systeme d'information" }
  }
  if (state.siIntegration === 'Oui' && !state.siSystems) {
    return { docId: 'transport_national_q8_integration_si', label: 'Q8 - systemes SI concernes' }
  }
  const missingContact: string[] = []
  if (!state.companyName) missingContact.push("nom de l'entreprise")
  if (!state.contactName) missingContact.push('personne a contacter')
  if (!state.phone) missingContact.push('telephone')
  if (!state.email) missingContact.push('e-mail')
  if (missingContact.length > 0) {
    return { docId: 'transport_national_coordonnees', label: `Q9 - coordonnees (manquants: ${missingContact.join(', ')})` }
  }
  return null
}

function getRemainingSteps(state: TransportNationalFlowState): string[] {
  const steps: string[] = []
  if (!state.cargoType) steps.push('Q1 - type de marchandise')
  if (!state.loadFormat) steps.push('Q2 - format des chargements')
  if (!state.tonnage) steps.push('Q3 - tonnage par camion')
  if (!state.temperatureControlled) steps.push('Q4 - temperature controlee')
  else if (state.temperatureControlled === 'Oui — temperature controlee' && !state.temperatureRange) {
    steps.push('Q4 - plage de temperature (sous-question de Q4)')
  }
  if (!state.cities) steps.push('Q5 - villes de chargement / dechargement')
  if (!state.prestationType) steps.push('Q6 - type de prestation')
  if (!state.frequency) steps.push('Q7 - frequence hebdomadaire')
  if (!state.siIntegration) steps.push("Q8 - integration SI")
  else if (state.siIntegration === 'Oui' && !state.siSystems) steps.push('Q8 - systemes SI (sous-question de Q8)')
  const missingContact: string[] = []
  if (!state.companyName) missingContact.push("nom de l'entreprise")
  if (!state.contactName) missingContact.push('personne a contacter')
  if (!state.phone) missingContact.push('telephone')
  if (!state.email) missingContact.push('e-mail')
  if (missingContact.length > 0) steps.push(`Q9 - coordonnees (manquants: ${missingContact.join(', ')})`)
  return steps
}

function getRemainingMainQuestionCount(state: TransportNationalFlowState) {
  let count = 0
  if (!state.cargoType) count += 1
  if (!state.loadFormat) count += 1
  if (!state.tonnage) count += 1
  if (!state.temperatureControlled || (state.temperatureControlled === 'Oui — temperature controlee' && !state.temperatureRange)) count += 1
  if (!state.cities) count += 1
  if (!state.prestationType) count += 1
  if (!state.frequency) count += 1
  if (!state.siIntegration || (state.siIntegration === 'Oui' && !state.siSystems)) count += 1
  if (!state.companyName || !state.contactName || !state.phone || !state.email) count += 1
  return count
}

function formatStateLines(state: TransportNationalFlowState): string[] {
  const lines: string[] = []
  if (state.cargoType) lines.push(`- Type de marchandise deja fourni: ${state.cargoType}`)
  if (state.loadFormat) lines.push(`- Format de chargement deja fourni: ${state.loadFormat}`)
  if (state.tonnage) lines.push(`- Tonnage deja fourni: ${state.tonnage}`)
  if (state.temperatureControlled) lines.push(`- Temperature controlee: ${state.temperatureControlled}`)
  if (state.temperatureRange) lines.push(`- Plage de temperature: ${state.temperatureRange}`)
  if (state.cities) lines.push(`- Villes deja fournies: ${state.cities}`)
  if (state.prestationType) lines.push(`- Type de prestation deja fourni: ${state.prestationType}`)
  if (state.frequency) lines.push(`- Frequence deja fournie: ${state.frequency}`)
  if (state.siIntegration) lines.push(`- Integration SI: ${state.siIntegration}`)
  if (state.siSystems) lines.push(`- Systemes SI: ${state.siSystems}`)
  if (state.companyName) lines.push(`- Entreprise deja fournie: ${state.companyName}`)
  if (state.contactName) lines.push(`- Contact deja fourni: ${state.contactName}`)
  if (state.phone) lines.push(`- Telephone deja fourni: ${state.phone}`)
  if (state.email) lines.push(`- E-mail deja fourni: ${state.email}`)
  return lines
}

// ─── Exports ─────────────────────────────────────────────────────────────────

export const TRANSPORT_NATIONAL_RAG_KNOWLEDGE = parseTransportNationalKnowledge(
  transportNationalRagRaw as TransportNationalRagFile,
)

export const TRANSPORT_NATIONAL_HINTS = [
  ...new Set([
    ...TRANSPORT_NATIONAL_TOPIC_HINTS,
    'ftl national',
    'ltl national',
    'tonnage',
    'porteur moyen',
    'porteur grand',
    'fourgon',
    'vul',
    'temperature controlee',
    'chaine du froid',
    'affretement',
  ]),
]

export function buildTransportNationalFlowGuidance(
  currentQuestion: string,
  history: ChatMessage[],
): TransportNationalFlowGuidance | null {
  const allUserMessages = history.filter((message) => message.role === 'user')
  const recentUserMessages = allUserMessages.slice(-6)
  const activeTopic =
    isTransportNationalTopic(currentQuestion) ||
    allUserMessages.some((message) => isTransportNationalTopic(message.content))

  if (!activeTopic) return null

  const currentLooksInformational =
    isInformationalTransportNationalQuestion(currentQuestion) && !isQualificationIntent(currentQuestion)
  const recentQualificationIntent = recentUserMessages.some((message) => isQualificationIntent(message.content))
  const currentQualificationIntent = isQualificationIntent(currentQuestion)

  if (!currentQualificationIntent && !recentQualificationIntent && currentLooksInformational) {
    return null
  }

  const state = extractFlowState(history)
  const nextStep = getNextMissingStep(state)
  const nextQuestion = getTransportNationalNextQuestion(state)
  const stateLines = formatStateLines(state)
  const latestMessage = history[history.length - 1]
  const latestIsClarificationOnly =
    latestMessage?.role === 'user' && isClarificationOnlyTransportNationalMessage(latestMessage.content)
  const stateBeforeLatestUser =
    latestIsClarificationOnly && latestMessage ? extractFlowState(history.slice(0, -1)) : state
  const pendingStepBeforeClarification = latestIsClarificationOnly ? getNextMissingStep(stateBeforeLatestUser) : null
  const remainingSteps = getRemainingSteps(state)
  const remainingMainQuestionCount = getRemainingMainQuestionCount(state)

  const instructionLines = [
    'Mode qualification Transport Routier National actif.',
    "Avant de proposer une offre, un tarif ou un devis, tu dois faire suivre le flux de qualification Transport National.",
    "Reste strictement dans le contexte Transport National et ne pose aucune question specifique a la Messagerie ou au Freight tant que l'utilisateur ne change pas explicitement de service.",
    "N'utilise JAMAIS un ordre alternatif. Si des informations d'etapes plus tardives ont deja ete donnees, pose quand meme la PREMIERE etape encore manquante.",
    "Pose une seule question a la fois. Va directement a l'etape ENCORE MANQUANTE indiquee ci-dessous — saute sans commentaire toutes les etapes deja renseignees.",
    "Une sous-question rattachee a une question deja ouverte ne compte JAMAIS comme une nouvelle question numerotee. Exemple: la plage de temperature reste une sous-question de Q4, et les systemes SI restent une sous-question de Q8.",
    "Si une information a ete mentionnee par l'utilisateur dans n'importe quel message precedent (meme implicitement, meme de facon informelle), considere-la comme confirmee et NE LA REDEMANDE JAMAIS, meme pour verification.",
    "Si l'utilisateur corrige une reponse precedente, la DERNIERE formulation de l'utilisateur remplace les precedentes.",
    "Accepte des reponses courtes, partielles ou formulees naturellement. Si une reponse est exploitable, marque-la comme recue et passe a l'etape manquante suivante.",
    "Ne pose pas de questions hors sequence, sauf si une clarification est indispensable pour completer l'etape courante.",
    "Si l'utilisateur demande une clarification pendant le flux, reponds brievement et precisement a cette clarification.",
    "Quand le dernier message utilisateur est une demande de clarification et non une reponse exploitable, N'ASSUME AUCUNE REPONSE, ne fais pas avancer le formulaire et n'enchaine pas vers l'etape suivante dans le meme message.",
    "Apres une clarification, attends la reponse de l'utilisateur. Ne repose la question en attente qu'en une courte phrase si c'est vraiment utile, et n'ouvre jamais la question suivante tant que l'utilisateur n'a pas repondu.",
    "Q2 porte sur le FORMAT des chargements, pas sur le poids des colis ni sur les destinataires. Q3 porte sur le TONNAGE par camion.",
    "Pour Q4 (temperature): si la reponse est Oui, pose immediatement la sous-question sur la plage de temperature avant de passer a Q5.",
    "Pour Q5, il faut bien les DEUX cotes: ville(s) de chargement et ville(s) de dechargement. Une seule ville brute n'est pas suffisante sauf si l'utilisateur dit explicitement que c'est la meme ville pour les deux.",
    "Pour Q8 (integration SI): si la reponse est Oui, demande quels systemes sont concernes (ERP, EDI, TMS, WMS, e-commerce, marketplace) avant de passer aux coordonnees.",
    "Quand les 8 questions de qualification sont completes, collecte le nom de l'entreprise, le contact, le telephone, l'e-mail et les commentaires optionnels. Ne re-demande que les champs encore absents — ne presente pas un formulaire complet si certains champs sont deja connus dans les informations confirmees ci-dessus.",
    "Une fois toutes les informations collectees, clos directement avec le message de cloture exact — n'ajoute aucun resume, aucune reformulation, aucune phrase supplementaire.",
  ]

  if (stateLines.length > 0) {
    instructionLines.push('')
    instructionLines.push('Informations DEJA CONFIRMEES dans la conversation (NE PAS redemander ces points):')
    instructionLines.push(...stateLines)
  }

  if (latestIsClarificationOnly && pendingStepBeforeClarification) {
    instructionLines.push('')
    instructionLines.push("Le dernier message utilisateur est une demande de clarification, pas une reponse valide au formulaire.")
    instructionLines.push(
      `Etape actuellement en attente: ${pendingStepBeforeClarification.label}. Reponds seulement a la clarification liee a cette etape.`,
    )
    instructionLines.push(
      "N'assume pas que cette etape est renseignee et ne passe surtout pas a l'etape suivante dans cette reponse.",
    )
  }

  if (nextStep && remainingSteps.length > 0) {
    instructionLines.push('')
    instructionLines.push(
      `ETAPES ENCORE MANQUANTES (${remainingMainQuestionCount} question(s) principale(s) restante(s)): ${remainingSteps.join(' → ')}.`,
    )
    if (latestIsClarificationOnly) {
      instructionLines.push(
        `Etape toujours en attente: ${nextStep.label}. Dans cette reponse precise, reponds uniquement a la clarification et attends la reponse de l'utilisateur.`,
      )
    } else {
      instructionLines.push(
        `Prochaine etape OBLIGATOIRE: ${nextStep.label}. Pose cette question maintenant et RIEN D'AUTRE.`,
      )
      if (nextQuestion) {
        instructionLines.push(`Question a poser maintenant: ${nextQuestion}`)
      }
    }
    instructionLines.push(
      "INTERDICTION ABSOLUE de resumer les informations collectees ou de clore la conversation tant que toutes les etapes ci-dessus ne sont pas completees.",
    )
  } else if (!nextStep) {
    instructionLines.push('')
    instructionLines.push(
      "FLUX ENTIEREMENT COMPLETE. Reponds avec EXACTEMENT ce message de cloture et RIEN D'AUTRE — sans resume, sans reformulation, sans phrase supplementaire: \"Merci ! Vos informations ont bien ete enregistrees. Notre equipe commerciale va etudier votre dossier et reviendra vers vous tres prochainement. A bientot !\"",
    )
  }

  return {
    instructionBlock: instructionLines.join('\n'),
    priorityDocIds: ['transport_national_intro', 'transport_national_flow_complet', nextStep?.docId]
      .filter((value): value is string => Boolean(value)),
  }
}
