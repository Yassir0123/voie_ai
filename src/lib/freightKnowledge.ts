import freightRagRaw from './freight_rag_chunks.json'
import type { ChatMessage } from './groq'

interface FreightRagFile {
  chunks?: FreightRagChunk[]
}

interface FreightRagChunk {
  id?: string
  topic?: string
  trigger_keywords?: string[]
  question_number?: number
  question?: string
  content?: string
  options?: string[]
  sub_options_lcl_aerien?: string[]
  sub_options_fcl?: string[]
  fields?: string[]
  closing_message?: string
}

export interface FreightKnowledgeDoc {
  id: string
  title: string
  category: string
  sourceType: 'freight_rag'
  content: string
  keywords: string[]
}

export interface FreightFlowGuidance {
  instructionBlock: string
  priorityDocIds: string[]
}

interface FreightFlowState {
  serviceType?: string
  flowDirection?: string
  origin?: string
  destination?: string
  transportMode?: string
  volume?: string
  frequency?: string
  incoterm?: string
  incotermNeedsHelp?: boolean
  cargoType?: string
  companyName?: string
  contactName?: string
  email?: string
  phone?: string
}

function parseFreightLocationParts(value?: string) {
  const cleaned = cleanInlineText(value)
  if (!cleaned) {
    return { country: undefined, city: undefined }
  }

  const explicitMatch = cleaned.match(
    /pays\s*[:\-]?\s*([^,;\n]+?)(?:\s*[,;]\s*ville\s*[:\-]?\s*([^,;\n]+))?$/i,
  )
  if (explicitMatch?.[1]) {
    return {
      country: cleanInlineText(explicitMatch[1]),
      city: cleanInlineText(explicitMatch[2]),
    }
  }

  const dashedParts = cleaned.split(/\s+-\s+/g).map((part) => cleanInlineText(part)).filter(Boolean)
  if (dashedParts.length >= 2) {
    return { country: dashedParts[0], city: dashedParts.slice(1).join(' - ') }
  }

  const commaParts = cleaned.split(/\s*,\s*/g).map((part) => cleanInlineText(part)).filter(Boolean)
  if (commaParts.length >= 2) {
    return { country: commaParts[0], city: commaParts.slice(1).join(', ') }
  }

  return { country: cleaned, city: undefined }
}

function isFreightLocationComplete(value?: string) {
  const { country, city } = parseFreightLocationParts(value)
  return Boolean(country && city)
}

function getFreightNextQuestion(state: FreightFlowState) {
  if (!state.serviceType) {
    return 'Quel type de service recherchez-vous ? Options: Transit douanier uniquement | Transport international (fret porte-a-porte) | Commissionnaire de transport | Multiple / combine.'
  }

  if (!state.flowDirection) {
    return 'Quel est le sens des flux ? Options: Import | Export | Les deux.'
  }

  if (!state.origin || !isFreightLocationComplete(state.origin)) {
    const { country } = parseFreightLocationParts(state.origin)
    return country && !isFreightLocationComplete(state.origin)
      ? `J'ai bien le pays d'origine: ${country}. Quelle est aussi la ville d'origine ?`
      : "Quel est le pays et la ville d'origine des marchandises ?"
  }

  if (!state.destination || !isFreightLocationComplete(state.destination)) {
    const { country } = parseFreightLocationParts(state.destination)
    return country && !isFreightLocationComplete(state.destination)
      ? `J'ai bien le pays de destination: ${country}. Quelle est aussi la ville de destination ?`
      : 'Quel est le pays et la ville de destination des marchandises ?'
  }

  if (!state.transportMode) {
    return 'Quel mode de transport souhaitez-vous ? Options: Maritime FCL | Maritime LCL | Aerien | Routier international | Ferroviaire | Multimodal.'
  }

  if (!state.volume) {
    return "Quel est le volume habituel des expeditions ?"
  }

  if (!state.frequency) {
    return "Quelle est la frequence d'expedition ?"
  }

  if (!state.incoterm) {
    return 'Quel Incoterm utilisez-vous ?'
  }

  if (!state.cargoType) {
    return 'Quel est le type de marchandise ?'
  }

  if (!state.companyName || !state.contactName || !state.phone || !state.email) {
    return "Pouvez-vous partager vos coordonnees de contact: entreprise, personne a contacter, telephone et e-mail ?"
  }

  return undefined
}

const FREIGHT_TOPIC_HINTS = [
  'freight',
  'global freight',
  'fret',
  'fret international',
  'transport international',
  'transit douanier',
  'dedouanement',
  'commissionnaire',
  'conteneur',
  'incoterm',
  'import',
  'export',
]

const FREIGHT_QUALIFICATION_HINTS = [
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
  'import',
  'export',
  'transit',
  'douane',
  'porte a porte',
  'commissionnaire',
  'conteneur',
  'fcl',
  'lcl',
  'aerien',
  'routier',
  'multimodal',
  'incoterm',
  'marchandise',
]

const FREIGHT_FAQ_HINTS = [
  'quels types',
  'quelles sont',
  'quelle est',
  'que signifie',
  'difference entre',
  'c est quoi',
  'qu est ce que',
  'qu est-ce que',
  'incoterm',
  'fcl',
  'lcl',
  'options',
  'formulaire',
  'case',
  'cases',
  'cocher',
  'choisit',
]

function repairMojibake(value: string) {
  if (!/[ÃƒÃ‚Ã¢]/.test(value)) {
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

function buildChunkTitle(chunk: FreightRagChunk, index: number) {
  const question = cleanInlineText(chunk.question)

  if (question) {
    return typeof chunk.question_number === 'number'
      ? `Qualification freight - Etape ${chunk.question_number}: ${question}`
      : `Qualification freight - ${question}`
  }

  const topic = cleanInlineText(chunk.topic).replace(/_/g, ' ') || `Bloc ${index + 1}`
  return `Qualification freight - ${topic}`
}

function parseFreightKnowledge(rawFile: FreightRagFile): FreightKnowledgeDoc[] {
  return (rawFile.chunks ?? []).flatMap((chunk, index) => {
    const id = cleanInlineText(chunk.id) || `freight-rag-${index + 1}`
    const topic = cleanInlineText(chunk.topic).replace(/_/g, ' ') || 'freight'
    const question = cleanInlineText(chunk.question)
    const content = cleanMultilineText(chunk.content)
    const triggerKeywords = cleanList(chunk.trigger_keywords)
    const options = cleanList(chunk.options)
    const lclAerienOptions = cleanList(chunk.sub_options_lcl_aerien)
    const fclOptions = cleanList(chunk.sub_options_fcl)
    const fields = cleanList(chunk.fields)
    const closingMessage = cleanInlineText(chunk.closing_message)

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

    if (lclAerienOptions.length > 0) {
      contentLines.push(`Sous-options LCL/Aerien: ${lclAerienOptions.join(' | ')}`)
    }

    if (fclOptions.length > 0) {
      contentLines.push(`Sous-options FCL: ${fclOptions.join(' | ')}`)
    }

    if (fields.length > 0) {
      contentLines.push(`Champs a collecter: ${fields.join(' | ')}`)
    }

    if (closingMessage) {
      contentLines.push(`Cloture recommandee: ${closingMessage}`)
    }

    const derivedKeywords = [
      topic,
      question,
      closingMessage,
      ...triggerKeywords,
      ...options,
      ...lclAerienOptions,
      ...fclOptions,
      ...fields,
    ]

    return [
      {
        id,
        title: buildChunkTitle(chunk, index),
        category: 'freight_rag',
        sourceType: 'freight_rag' as const,
        content: contentLines.filter(Boolean).join('\n'),
        keywords: [...new Set([...derivedKeywords, ...tokenize(derivedKeywords.join(' '))].filter(Boolean))],
      },
    ]
  })
}

function detectServiceType(value: string) {
  const normalized = normalizeText(value)

  if (
    normalized.includes('multiple') ||
    normalized.includes('combine') ||
    normalized.includes('combin')
  ) {
    return 'Multiple / combine'
  }

  if (normalized.includes('commissionnaire')) {
    return 'Commissionnaire de transport (organisation complete)'
  }

  if (
    normalized.includes('porte a porte') ||
    normalized.includes('door to door') ||
    normalized.includes('transport international')
  ) {
    return 'Transport international (fret porte-a-porte)'
  }

  if (normalized.includes('transit douanier') || (normalized.includes('douane') && normalized.includes('transit'))) {
    return 'Transit douanier uniquement'
  }

  return undefined
}

function detectFlowDirection(value: string) {
  const normalized = normalizeText(value)

  const hasImport = normalized.includes('import')
  const hasExport = normalized.includes('export')

  if (hasImport && hasExport) {
    return 'Import & Export (les deux)'
  }

  if (hasImport) {
    return 'Import uniquement'
  }

  if (hasExport) {
    return 'Export uniquement'
  }

  return undefined
}

function detectRouteEndpoints(value: string) {
  const normalized = normalizeText(cleanInlineText(value))
  const routeMatch = normalized.match(/\b(?:de|depuis|from)\s+(.+?)\s+(?:vers|a|to)\s+(.+)/)

  if (!routeMatch) {
    return {}
  }

  return {
    origin: cleanInlineText(routeMatch[1]),
    destination: cleanInlineText(routeMatch[2]),
  }
}

function extractPlainLocationAnswer(value: string): string | undefined {
  const withoutParens = cleanInlineText(value).replace(/\s*\([^)]*\)/g, '').trim()
  if (!withoutParens || withoutParens.length < 2) return undefined
  const normalized = normalizeText(withoutParens)
  const hasQuestionWord = /\b(quel|quelle|comment|pourquoi|quand|combien|est.ce)\b/.test(normalized)
  const hasServiceKeyword = /\b(freight|messagerie|transport|fret)\b/.test(normalized)
  if (hasQuestionWord || hasServiceKeyword) return undefined
  return withoutParens
}

function detectOrigin(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('origine')) {
    const explicitMatch = value.match(/origine\s*[:\-]?\s*(.+?)(?:\n|$)/i)
    const extracted = cleanInlineText(explicitMatch?.[1])
    if (extracted) return extracted
  }

  // "pays X, ville Y" or "pays: X, ville: Y"
  const paysMatch = value.match(/pays\s*[:\-]?\s*([^,\n;(]+?)(?:\s*[,;]\s*(?:ville\s*[:\-]?\s*)?([^,\n;)(]+))?(?:\s*$)/i)
  if (paysMatch?.[1]) {
    const country = cleanInlineText(paysMatch[1])
    const city = cleanInlineText(paysMatch[2])
    if (country) return city ? `${country} - ${city}` : country
  }

  // "depuis X" / "en provenance de X"
  const depuisMatch = normalized.match(/\b(?:depuis|vient de|provient de|en provenance de)\s+([a-z][a-z\s]+?)(?:\s*[,.]|$)/)
  if (depuisMatch?.[1]) return cleanInlineText(depuisMatch[1])

  return detectRouteEndpoints(value).origin
}

function detectDestination(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('destination')) {
    const explicitMatch = value.match(/destination\s*[:\-]?\s*(.+?)(?:\n|$)/i)
    const extracted = cleanInlineText(explicitMatch?.[1])
    if (extracted) return extracted
  }

  // "pays destination X, ville Y"
  const paysDestMatch = value.match(/pays\s+(?:de\s+)?destination\s*[:\-]?\s*([^,\n;(]+?)(?:\s*[,;]\s*(?:ville\s*[:\-]?\s*)?([^,\n;)(]+))?(?:\s*$)/i)
  if (paysDestMatch?.[1]) {
    const country = cleanInlineText(paysDestMatch[1])
    const city = cleanInlineText(paysDestMatch[2])
    if (country) return city ? `${country} - ${city}` : country
  }

  // "vers X" / "livraison à X"
  const versMatch = normalized.match(/\b(?:vers|livre a|livrer a|arrive a|livraison a)\s+([a-z][a-z\s]+?)(?:\s*[,.]|$)/)
  if (versMatch?.[1]) return cleanInlineText(versMatch[1])

  return detectRouteEndpoints(value).destination
}

function detectTransportMode(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('multimodal')) {
    return 'Multimodal (combinaison de plusieurs modes)'
  }

  if (normalized.includes('ferroviaire') || normalized.includes('rail')) {
    return 'Ferroviaire'
  }

  if (
    normalized.includes('routier') ||
    normalized.includes('tir') ||
    normalized.includes('cmr') ||
    normalized.includes('camion')
  ) {
    return 'Routier international (TIR / CMR)'
  }

  if (normalized.includes('aerien') || normalized.includes('avion') || normalized.includes('air freight')) {
    return 'Aerien'
  }

  if (normalized.includes('lcl') || normalized.includes('groupage')) {
    return 'Maritime - LCL (groupage / conteneur partage)'
  }

  if (
    normalized.includes('fcl') ||
    normalized.includes('conteneur complet') ||
    normalized.includes('container complet')
  ) {
    return 'Maritime - FCL (conteneur complet)'
  }

  if (normalized.includes('maritime') || normalized.includes('bateau') || normalized.includes('navire')) {
    return 'Maritime - FCL (conteneur complet)'
  }

  return undefined
}

function detectVolume(value: string, transportMode?: string) {
  const normalized = normalizeText(value)
  const currentMode = normalizeText(transportMode ?? '')
  const isRoadRail = currentMode.includes('routier') || currentMode.includes('ferroviaire')

  if (isRoadRail) {
    if (
      normalized.includes('camion complet') ||
      normalized.includes('ftl') ||
      normalized.includes('pleine charge')
    ) {
      return 'Camion complet (FTL)'
    }

    if (
      normalized.includes('groupage') ||
      normalized.includes('ltl') ||
      normalized.includes('demi camion') ||
      normalized.includes('chargement partiel')
    ) {
      return 'Groupage routier (LTL)'
    }

    const weightMatch = normalized.match(/(\d+[\.,]?\d*)\s*(tonne|tonnes|kg|kilogramme|kilo)/)
    if (weightMatch) {
      return `${weightMatch[1]} ${weightMatch[2]}`
    }

    const volumeMatch = normalized.match(/(\d+[\.,]?\d*)\s*(m3|m³|metre cube|metres cubes|cbm)/)
    if (volumeMatch) {
      return `${volumeMatch[1]} m³`
    }

    const truckMatch = normalized.match(/(\d+)\s*(camion|camions|truck|trucks)/)
    if (truckMatch) {
      return `${truckMatch[1]} camion(s)`
    }
  }

  if (
    normalized.includes('flat rack') ||
    normalized.includes('open top') ||
    normalized.includes('hors gabarit')
  ) {
    return 'Flat Rack / Open Top (hors gabarit)'
  }

  if (normalized.includes('citerne') || normalized.includes('tank')) {
    return 'Citerne (Tank)'
  }

  if (normalized.includes('reefer') || normalized.includes('frigorifique')) {
    return "Reefer (frigorifique - 20' ou 40')"
  }

  if (normalized.includes("45'") || normalized.includes('45 hc') || normalized.includes('45 high cube')) {
    return "45' High Cube"
  }

  if (normalized.includes("40' high cube") || normalized.includes('40 hc') || normalized.includes('40 high cube')) {
    return "40' High Cube"
  }

  if (
    normalized.includes("40' standard") ||
    normalized.includes('40 standard') ||
    (normalized.includes("40'") && !normalized.includes('high cube'))
  ) {
    return "40' Standard"
  }

  if (normalized.includes("20'") || normalized.includes('20 standard') || normalized.includes("20' standard")) {
    return "20' Standard"
  }

  // vrac / colis are not valid volume answers for road or rail — those use FTL / LTL / weight
  if (!isRoadRail) {
    if (
      normalized.includes('vrac') ||
      (currentMode.includes('lcl') && normalized.includes('colis')) ||
      (currentMode.includes('aerien') && normalized.includes('colis'))
    ) {
      return normalized.includes('vrac') ? 'Vrac' : 'Colis'
    }

    if (normalized.includes('colis')) {
      return 'Colis'
    }
  }

  return undefined
}

function detectFrequency(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('quotid')) {
    return "Quotidienne"
  }

  if (
    normalized.includes('1 a 5 fois par semaine') ||
    normalized.includes('1 a 5 / semaine') ||
    normalized.includes('par semaine')
  ) {
    return '1 a 5 fois par semaine'
  }

  if (
    normalized.includes('1 a 4 fois par mois') ||
    normalized.includes('1 a 4 / mois') ||
    normalized.includes('par mois')
  ) {
    return '1 a 4 fois par mois'
  }

  if (
    normalized.includes('moins d une fois par mois') ||
    normalized.includes('ponctuel') ||
    normalized.includes('occasionnel')
  ) {
    return "Moins d'une fois par mois"
  }

  return undefined
}

function detectIncoterm(value: string) {
  const normalized = normalizeText(value)
  const incoterms = ['exw', 'fca', 'fas', 'fob', 'cfr', 'cif', 'cpt', 'cip', 'dap', 'dpu', 'ddp']

  const detected = incoterms.find((incoterm) => new RegExp(`\\b${incoterm}\\b`, 'i').test(normalized))
  return detected ? detected.toUpperCase() : undefined
}

function detectIncotermKnowledgeGap(value: string) {
  const normalized = normalizeText(value)

  return (
    normalized.includes('je ne sais pas') ||
    normalized.includes('je sais pas') ||
    normalized.includes('je ne connais pas') ||
    normalized.includes('aucun incoterm') ||
    normalized.includes('pas d incoterm') ||
    normalized.includes('incoterm inconnu')
  )
}

function detectCargoType(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('danger') || normalized.includes('imo') || normalized.includes('adr') || normalized.includes('iata') || normalized.includes('dgr')) {
    return 'Marchandises dangereuses - IMO / ADR / IATA (DGR)'
  }

  if (normalized.includes('frais') || normalized.includes('temperature controlee') || normalized.includes('chaine du froid')) {
    return 'Produits frais / sous temperature controlee'
  }

  if (normalized.includes('pharma') || normalized.includes('medical')) {
    return 'Produits pharmaceutiques / Medical'
  }

  if (normalized.includes('chimique')) {
    return 'Produits chimiques (non dangereux)'
  }

  if (normalized.includes('agro') || normalized.includes('alimentaire') || normalized.includes('food')) {
    return 'Produits agroalimentaires'
  }

  if (normalized.includes('matiere premiere') || normalized.includes('vrac')) {
    return 'Matieres premieres / Vrac'
  }

  if (normalized.includes('textile') || normalized.includes('habillement')) {
    return 'Textile & Habillement'
  }

  if (normalized.includes('electronique') || normalized.includes('high tech') || normalized.includes('high-tech')) {
    return 'Electronique / High-Tech'
  }

  if (normalized.includes('machine') || normalized.includes('equipement industriel')) {
    return 'Equipements industriels / Machines'
  }

  if (normalized.includes('vehicule') || normalized.includes('engin') || normalized.includes('roro') || normalized.includes('ro ro')) {
    return 'Vehicules & engins (RoRo / Flat Rack)'
  }

  if (normalized.includes('e commerce') || normalized.includes('e-commerce') || normalized.includes('postal')) {
    return 'Colis postaux / E-commerce'
  }

  if (
    normalized.includes('manufacture') ||
    normalized.includes('produit fini') ||
    normalized.includes('marchandise generale')
  ) {
    return 'Marchandises generales (produits manufactures, emballes)'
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

function extractUnnamedContactParts(value: string) {
  const email = detectEmail(value)
  const phone = detectPhone(value)
  const parts = value
    .split(/[\n,;|]+/g)
    .map((part) => cleanInlineText(part))
    .filter(Boolean)
    .filter((part) => part !== email && part !== phone)
    .filter((part) => !(email && part.includes(email)))
    .filter((part) => !(phone && part.includes(phone)))

  return parts
}

function detectCompanyName(value: string) {
  const explicitMatch = value.match(/(?:entreprise|societe|company|organisation)\s*[:\-]?\s*([^\n,;|]+)/i)
  if (explicitMatch?.[1]) {
    return cleanInlineText(explicitMatch[1])
  }

  if (!detectEmail(value) && !detectPhone(value)) {
    return undefined
  }

  const parts = extractUnnamedContactParts(value)
  // Exclude parts that start with person/contact labels — those are the contact name, not the company
  const personLabelRe = /^(?:nom|prenom|contact|personne|titre|poste|role|m\.|mr|mme|mlle)\s*[:\-]/i
  const companyPart = parts.find((p) => !personLabelRe.test(p))
  return companyPart ?? undefined
}

function detectContactName(value: string) {
  const explicitMatch = value.match(
    /(?:personne a contacter|contact|nom)\s*[:\-]?\s*([^\n,;|]+)/i,
  )
  if (explicitMatch?.[1]) {
    return cleanInlineText(explicitMatch[1])
  }

  if (!detectEmail(value) && !detectPhone(value)) {
    return undefined
  }

  const parts = extractUnnamedContactParts(value)
  if (parts.length >= 2) {
    return parts[1]
  }

  return undefined
}

function assistantWasAskingAbout(keyword: string, history: ChatMessage[], userIndex: number): boolean {
  const prevAssistant = history.slice(0, userIndex).filter((m) => m.role === 'assistant').slice(-1)[0]
  if (!prevAssistant) return false
  return normalizeText(prevAssistant.content).includes(normalizeText(keyword))
}

function extractFlowState(history: ChatMessage[]) {
  const state: FreightFlowState = {}

  for (let i = 0; i < history.length; i++) {
    const message = history[i]
    if (message.role !== 'user') continue

    const { content } = message
    if (isClarificationOnlyFreightMessage(content)) continue

    const route = detectRouteEndpoints(content)

    state.serviceType = detectServiceType(content) ?? state.serviceType
    state.flowDirection = detectFlowDirection(content) ?? state.flowDirection

    // Origin: try explicit patterns first, then use assistant context for plain answers
    const explicitOrigin = route.origin ?? detectOrigin(content)
    if (explicitOrigin) {
      state.origin = explicitOrigin
    } else if (!state.origin) {
      const askingOrigin =
        assistantWasAskingAbout('origine', history, i) ||
        assistantWasAskingAbout("d ou proviennent", history, i) ||
        assistantWasAskingAbout("pays d origine", history, i)
      if (askingOrigin) {
        state.origin = extractPlainLocationAnswer(content) ?? state.origin
      }
    }

    // Destination: try explicit patterns first, then use assistant context
    const explicitDestination = route.destination ?? detectDestination(content)
    if (explicitDestination) {
      state.destination = explicitDestination
    } else if (!state.destination) {
      const askingDestination =
        assistantWasAskingAbout('destination', history, i) ||
        assistantWasAskingAbout('livrees', history, i) ||
        assistantWasAskingAbout('livraison', history, i)
      if (askingDestination) {
        state.destination = extractPlainLocationAnswer(content) ?? state.destination
      }
    }

    state.transportMode = detectTransportMode(content) ?? state.transportMode
    state.volume = detectVolume(content, state.transportMode) ?? state.volume
    state.frequency = detectFrequency(content) ?? state.frequency
    state.incoterm = detectIncoterm(content) ?? state.incoterm
    state.incotermNeedsHelp = detectIncotermKnowledgeGap(content) || state.incotermNeedsHelp
    state.cargoType = detectCargoType(content) ?? state.cargoType
    state.companyName = detectCompanyName(content) ?? state.companyName
    state.contactName = detectContactName(content) ?? state.contactName
    state.email = detectEmail(content) ?? state.email
    state.phone = detectPhone(content) ?? state.phone
  }

  return state
}

function isFreightTopic(value: string) {
  return hasHint(value, FREIGHT_TOPIC_HINTS)
}

export function isFreightTopicReference(value: string) {
  return isFreightTopic(value)
}

function isInformationalFreightQuestion(value: string) {
  return hasHint(value, FREIGHT_FAQ_HINTS)
}

function hasFreightSelectionIntent(value: string) {
  return /\b(je veux|je voudrais|je choisis|je prends|je prefere|nous voulons|on veut|non je veux|plutot|ce sera|c'est pour|c est pour)\b/i.test(
    value,
  )
}

function isClarificationOnlyFreightMessage(value: string) {
  return isQuestionLike(value) && isInformationalFreightQuestion(value) && !hasFreightSelectionIntent(value)
}

function hasQualificationPayload(value: string) {
  return Boolean(
    detectServiceType(value) ||
      detectFlowDirection(value) ||
      detectOrigin(value) ||
      detectDestination(value) ||
      detectTransportMode(value) ||
      detectVolume(value) ||
      detectFrequency(value) ||
      detectIncoterm(value) ||
      detectCargoType(value) ||
      detectCompanyName(value) ||
      detectContactName(value) ||
      detectPhone(value) ||
      detectEmail(value),
  )
}

function isQualificationIntent(value: string) {
  if (isClarificationOnlyFreightMessage(value)) {
    return false
  }

  return hasHint(value, FREIGHT_QUALIFICATION_HINTS) || hasQualificationPayload(value)
}

function getRemainingSteps(state: FreightFlowState): string[] {
  const steps: string[] = []
  if (!state.serviceType) steps.push('Q1 - type de service')
  if (!state.flowDirection) steps.push('Q2 - sens des flux')
  if (!state.origin || !isFreightLocationComplete(state.origin)) steps.push('Q3 - origine des marchandises')
  if (!state.destination || !isFreightLocationComplete(state.destination)) steps.push('Q4 - destination des marchandises')
  if (!state.transportMode) steps.push('Q5 - mode de transport')
  if (!state.volume) steps.push('Q6 - volume des expeditions')
  if (!state.frequency) steps.push("Q7 - frequence d'expedition")
  if (!state.incoterm) steps.push('Q8 - Incoterm')
  if (!state.cargoType) steps.push('Q9 - type de marchandise')
  const missingContact: string[] = []
  if (!state.companyName) missingContact.push("nom de l'entreprise")
  if (!state.contactName) missingContact.push('personne a contacter')
  if (!state.phone) missingContact.push('telephone')
  if (!state.email) missingContact.push('e-mail')
  if (missingContact.length > 0) steps.push(`Q10 - coordonnees (manquants: ${missingContact.join(', ')})`)
  return steps
}

function getNextMissingStep(state: FreightFlowState) {
  if (!state.serviceType) {
    return { docId: 'freight_q1_type_service', label: 'Q1 - type de service' }
  }

  if (!state.flowDirection) {
    return { docId: 'freight_q2_sens_flux', label: 'Q2 - sens des flux' }
  }

  if (!state.origin || !isFreightLocationComplete(state.origin)) {
    return { docId: 'freight_q3_origine', label: "Q3 - origine des marchandises" }
  }

  if (!state.destination || !isFreightLocationComplete(state.destination)) {
    return { docId: 'freight_q4_destination', label: 'Q4 - destination des marchandises' }
  }

  if (!state.transportMode) {
    return { docId: 'freight_q5_mode_transport', label: 'Q5 - mode de transport' }
  }

  if (!state.volume) {
    return { docId: 'freight_q6_volume', label: "Q6 - volume habituel des expeditions" }
  }

  if (!state.frequency) {
    return { docId: 'freight_q7_frequence', label: "Q7 - frequence d'expedition" }
  }

  if (!state.incoterm) {
    return { docId: 'freight_q8_incoterm', label: 'Q8 - Incoterm' }
  }

  if (!state.cargoType) {
    return { docId: 'freight_q9_type_marchandise', label: 'Q9 - type de marchandise' }
  }

  const missingContact: string[] = []
  if (!state.companyName) missingContact.push("nom de l'entreprise")
  if (!state.contactName) missingContact.push('personne a contacter')
  if (!state.phone) missingContact.push('telephone')
  if (!state.email) missingContact.push('e-mail')
  if (missingContact.length > 0) {
    return { docId: 'freight_coordonnees', label: `Q10 - coordonnees (manquants: ${missingContact.join(', ')})` }
  }

  return null
}

function formatStateLines(state: FreightFlowState) {
  const lines: string[] = []

  if (state.serviceType) {
    lines.push(`- Type de service deja fourni: ${state.serviceType}`)
  }

  if (state.flowDirection) {
    lines.push(`- Sens des flux deja fourni: ${state.flowDirection}`)
  }

  if (state.origin) {
    lines.push(
      isFreightLocationComplete(state.origin)
        ? `- Origine deja fournie: ${state.origin}`
        : `- Origine partielle deja fournie: ${state.origin}`,
    )
  }

  if (state.destination) {
    lines.push(
      isFreightLocationComplete(state.destination)
        ? `- Destination deja fournie: ${state.destination}`
        : `- Destination partielle deja fournie: ${state.destination}`,
    )
  }

  if (state.transportMode) {
    lines.push(`- Mode de transport deja fourni: ${state.transportMode}`)
  }

  if (state.volume) {
    lines.push(`- Volume deja fourni: ${state.volume}`)
  }

  if (state.frequency) {
    lines.push(`- Frequence deja fournie: ${state.frequency}`)
  }

  if (state.incoterm) {
    lines.push(`- Incoterm deja fourni: ${state.incoterm}`)
  } else if (state.incotermNeedsHelp) {
    lines.push("- Le client indique ne pas connaitre son Incoterm: explique brievement puis reprends Q8.")
  }

  if (state.cargoType) {
    lines.push(`- Type de marchandise deja fourni: ${state.cargoType}`)
  }

  if (state.companyName) {
    lines.push(`- Entreprise deja fournie: ${state.companyName}`)
  }

  if (state.contactName) {
    lines.push(`- Contact deja fourni: ${state.contactName}`)
  }

  if (state.phone) {
    lines.push(`- Telephone deja fourni: ${state.phone}`)
  }

  if (state.email) {
    lines.push(`- E-mail deja fourni: ${state.email}`)
  }

  return lines
}

export const FREIGHT_RAG_KNOWLEDGE = parseFreightKnowledge(freightRagRaw as FreightRagFile)

export const FREIGHT_HINTS = [
  ...new Set([
    ...FREIGHT_TOPIC_HINTS,
    'fcl',
    'lcl',
    'transit douanier',
    'commissionnaire',
    'porte a porte',
    'incoterm',
    'conteneur 20',
    'conteneur 40',
    'reefer',
    'flat rack',
    'roro',
  ]),
]

export function buildFreightFlowGuidance(
  currentQuestion: string,
  history: ChatMessage[],
): FreightFlowGuidance | null {
  const allUserMessages = history.filter((message) => message.role === 'user')
  const recentUserMessages = allUserMessages.slice(-6)
  const activeTopic =
    isFreightTopic(currentQuestion) ||
    allUserMessages.some((message) => isFreightTopic(message.content))

  if (!activeTopic) {
    return null
  }

  const currentLooksInformational =
    isInformationalFreightQuestion(currentQuestion) && !isQualificationIntent(currentQuestion)
  const recentQualificationIntent = recentUserMessages.some((message) => isQualificationIntent(message.content))
  const currentQualificationIntent = isQualificationIntent(currentQuestion)

  if (!currentQualificationIntent && !recentQualificationIntent && currentLooksInformational) {
    return null
  }

  const state = extractFlowState(history)
  const nextStep = getNextMissingStep(state)
  const nextQuestion = getFreightNextQuestion(state)
  const stateLines = formatStateLines(state)
  const latestMessage = history[history.length - 1]
  const latestIsClarificationOnly =
    latestMessage?.role === 'user' && isClarificationOnlyFreightMessage(latestMessage.content)
  const stateBeforeLatestUser =
    latestIsClarificationOnly && latestMessage ? extractFlowState(history.slice(0, -1)) : state
  const pendingStepBeforeClarification = latestIsClarificationOnly ? getNextMissingStep(stateBeforeLatestUser) : null

  const instructionLines = [
    'Mode qualification Freight & Transport International actif.',
    "Avant de proposer une offre, un tarif ou un devis, tu dois faire suivre le flux de qualification Freight.",
    "Reste strictement dans le contexte Freight actif et ne pose aucune question specifique a la Messagerie tant que l'utilisateur ne change pas explicitement de service.",
    "Pose une seule question a la fois. Va directement a l'etape ENCORE MANQUANTE indiquee ci-dessous — saute sans commentaire toutes les etapes deja renseignees.",
    "Pour Q3 et Q4, la reponse n'est complete que si le pays ET la ville sont connus. Un pays seul ou une ville seule reste une reponse partielle et ne permet pas de passer a l'etape suivante.",
    "Si une information a ete mentionnee par l'utilisateur dans n'importe quel message precedent (meme implicitement, meme de facon informelle), considere-la comme confirmee et NE LA REDEMANDE JAMAIS, meme pour verification.",
    "Si l'utilisateur corrige une reponse precedente, la DERNIERE formulation de l'utilisateur remplace les precedentes.",
    "Accepte des reponses courtes, partielles ou formulees naturellement. Si une reponse est exploitable, marque-la comme recue et passe a l'etape manquante suivante.",
    "Ne pose pas de questions hors sequence, sauf si une clarification est indispensable pour completer l'etape courante.",
    "Si l'utilisateur demande une clarification pendant le flux, reponds brievement et precisement a cette clarification.",
    "Quand le dernier message utilisateur est une demande de clarification et non une reponse exploitable, N'ASSUME AUCUNE REPONSE, ne fais pas avancer le formulaire et n'enchaine pas vers l'etape suivante dans le meme message.",
    "Apres une clarification, attends la reponse de l'utilisateur. Ne repose la question en attente qu'en une courte phrase si c'est vraiment utile, et n'ouvre jamais la question suivante tant que l'utilisateur n'a pas repondu.",
    "Pour Q6, adapte la question au mode de transport deja choisi: Colis/Vrac si LCL ou Aerien; type de conteneur (20', 40', 40'HC, etc.) si FCL maritime; Camion complet (FTL), Groupage routier (LTL) ou volume en poids/m³ si Routier ou Ferroviaire. N'utilise JAMAIS les termes FCL ou LCL pour le transport routier ou ferroviaire.",
    "Si l'utilisateur ne connait pas son Incoterm, explique brievement qu'il s'agit d'une regle qui repartit les responsabilites de transport, puis aide-le a preciser le niveau de prise en charge souhaite sans inventer d'information.",
    "Quand les 9 questions de qualification sont completes, collecte le nom de l'entreprise, le contact, le telephone, l'e-mail et les commentaires optionnels. Ne re-demande que les champs encore absents — ne presente pas un formulaire complet si certains champs sont deja connus dans les informations confirmees ci-dessus.",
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

  const remainingSteps = getRemainingSteps(state)

  if (nextStep && remainingSteps.length > 0) {
    instructionLines.push('')
    instructionLines.push(
      `ETAPES ENCORE MANQUANTES (${remainingSteps.length} restante(s)): ${remainingSteps.join(' → ')}.`,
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
    priorityDocIds: ['freight_intro', 'freight_flow_complet', nextStep?.docId]
      .filter((value): value is string => Boolean(value)),
  }
}
