import finetuningDatasetRaw from './finetuning_dataset_v2.jsonl?raw'
import companyDatasetRaw from './lve_company_dataset.jsonl?raw'
import type { ChatMessage } from './groq'
import {
  buildFreightFlowGuidance,
  FREIGHT_HINTS,
  FREIGHT_RAG_KNOWLEDGE,
  isFreightTopicReference,
} from './freightKnowledge'
import {
  buildMessagerieFlowGuidance,
  MESSAGERIE_HINTS,
  MESSAGERIE_RAG_KNOWLEDGE,
  isMessagerieTopicReference,
} from './messagerieKnowledge'
import {
  buildTransportNationalFlowGuidance,
  TRANSPORT_NATIONAL_HINTS,
  TRANSPORT_NATIONAL_RAG_KNOWLEDGE,
  isTransportNationalTopicReference,
} from './transportNationalKnowledge'

type KnowledgeSourceType = 'company' | 'finetuning' | 'messagerie_rag' | 'freight_rag' | 'transport_national_rag'
type ActiveService = 'messagerie' | 'freight' | 'transport_national' | null

interface KnowledgeDoc {
  id: string
  title: string
  category: string
  sourceType: KnowledgeSourceType
  content: string
  keywords: string[]
  url?: string
}

interface KnowledgeSearchResult {
  doc: KnowledgeDoc
  score: number
  matchCount: number
}

interface CompanyContextResult {
  contextBlock: string
  sources: Array<Pick<KnowledgeDoc, 'title' | 'url' | 'sourceType'>>
}

interface FinetuningDatasetLine {
  messages?: Array<{
    role?: string
    content?: string
  }>
}

interface CompanyDatasetExample {
  question: string
  answer: string
}

export const ASSISTANT_INTRO_REPLY =
  "Bonjour, Je m'appelle Atlas, l'expert IA de La Voie Express Group.\nJe transforme vos besoins logistiques en solutions sur mesure et durables grace a un accompagnement one-stop-shop de bout en bout."

export const ASSISTANT_GREETING_REPLY =
  "Bonjour, Je m'appelle Atlas, l'expert IA de La Voie Express Group.\nJe transforme vos besoins logistiques en solutions sur mesure et durables grace a un accompagnement one-stop-shop de bout en bout."

export const ASSISTANT_IDENTITY_REPLY =
  "Je suis Atlas, l'expert IA de La Voie Express Group."

export const ASSISTANT_MISSION_REPLY =
  "Ma mission est de transformer vos besoins logistiques en solutions sur mesure et durables, avec un accompagnement one-stop-shop de bout en bout."

export const OUT_OF_SCOPE_REPLY =
  "Je peux surtout vous aider sur La Voie Express Group, ses services et les informations integrees a cette base. Si vous le souhaitez, reformulez votre demande dans ce perimetre et je vous repondrai avec plaisir."

const BASE_COMPANY_KNOWLEDGE: KnowledgeDoc[] = [
  {
    id: 'atlas-identity',
    title: 'Presentation de l assistant Atlas',
    category: 'assistant',
    sourceType: 'company',
    content:
      "Atlas est l'expert IA de La Voie Express Group. Il presente brievement sa mission ainsi: Bonjour, Je m'appelle Atlas, l'expert IA de La Voie Express Group. Je transforme vos besoins logistiques en solutions sur mesure et durables grace a un accompagnement one-stop-shop de bout en bout.",
    keywords: ['atlas', 'assistant', 'ia', 'qui es tu', 'qui es-tu', 'ta mission', 'ton role', 'bonjour', 'salut'],
  },
  {
    id: 'overview',
    title: 'Presentation du groupe',
    category: 'company',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/apropos/presentation',
    content:
      "La Voie Express Group est un groupe logistique marocain structure autour d'une offre globale et integree, issu du rapprochement strategique entre Buildings & Logistic Services (BLS) et La Voie Express. Le groupe est filiale de H&S Group et se positionne comme full logistic services provider couvrant la chaine logistique du fret international jusqu'au dernier kilometre. Le site met en avant plus de 25 annees d'experience, une presence nationale et internationale, et un modele centre sur l'excellence operationnelle, la fiabilite et la proximite client.",
    keywords: ['la voie express', 'lve', 'bls', 'h&s group', 'groupe', 'presentation', 'qui sommes-nous', 'full logistics service provider'],
  },
  {
    id: 'figures',
    title: 'Chiffres cles',
    category: 'company',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/',
    content:
      "Le site mentionne notamment 26+ annees d'experience, 50+ agences au Maroc, 1500+ vehicules et 3000+ collaborateurs sur la page d'accueil. D'autres pages donnent des chiffres differents selon le contexte, par exemple plus de 42 agences et plateformes, 650 camions ou plus de 600 000 m2 de surface de stockage exploitable. Quand une question porte sur les chiffres, il faut signaler qu'ils peuvent varier selon la page ou le perimetre presente.",
    keywords: ['chiffres', 'agences', 'vehicules', 'collaborateurs', 'camions', 'surface', 'stockage', 'experience'],
  },
  {
    id: 'history',
    title: 'Historique et dates cles',
    category: 'history',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/apropos/historique',
    content:
      "La page historique indique 1997 pour la creation du metier Messagerie & Express a Casablanca. Elle presente ensuite 2000 pour la structuration de la distribution nationale. En 2011, le groupe structure plusieurs activites: Logistics & 3PL, Tailor Pack & Product Customization, Property Development, ainsi qu'Asset & Property Management. En 2024, Global Freight est cree via l'integration de Marbar Logistics. Certaines pages institutionnelles parlent aussi d'un leadership depuis 1998: il faut donc distinguer l'historique detaille de la communication de marque.",
    keywords: ['historique', 'histoire', 'creation', '1997', '1998', '2000', '2011', '2024', 'marbar logistics'],
  },
  {
    id: 'governance',
    title: 'Gouvernance',
    category: 'governance',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/apropos/gouvernance',
    content:
      "La gouvernance est presentee comme fondee sur la transparence, l'integrite et l'amelioration continue. La page mentionne un conseil d'administration et plusieurs comites d'experts. Sont cites notamment le Comite Executif pour la gestion quotidienne et la mise en oeuvre de la strategie, le Comite d'audit pour la surveillance des processus financiers et des controles internes, le Comite d'investissement pour la strategie d'investissement et le suivi des risques, ainsi qu'un Comite ESG et Remuneration.",
    keywords: ['gouvernance', 'direction', 'management', 'comite executif', 'audit', 'investissement', 'esg', 'remuneration'],
  },
  {
    id: 'leadership',
    title: 'Leadership et presidence',
    category: 'leadership',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/',
    content:
      "La page d'accueil affiche Moncef Belkhayat comme President de La Voie Express Group. Son message insiste sur la convergence entre BLS et La Voie Express, sur la construction d'un acteur logistique integre de reference au Maroc et sur une logistique moderne, responsable et alignee avec les standards internationaux.",
    keywords: ['president', 'moncef belkhayat', 'leadership', 'mot du president'],
  },
  {
    id: 'translines',
    title: 'LVE Translines',
    category: 'services',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Translines couvre le transport routier au Maroc et l'affretement. La page met en avant une flotte diversifiee de 5 tonnes a 25 tonnes, le transport national complet FTL, la tracabilite temps reel et des equipes dediees. C'est l'offre orientee transport et affretement.",
    keywords: ['translines', 'transport', 'affretement', 'ftl', 'flotte', 'camion'],
  },
  {
    id: 'logistics',
    title: 'LVE Logistics',
    category: 'services',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Logistics est l'activite entreposage et gestion de stock. Le site parle de plus de 600 000 m2 d'entrepots, de gestion WMS integree, de preparation de commandes et d'inventaires cycliques. L'offre vise l'optimisation de la chaine d'approvisionnement de la reception jusqu'a l'expedition.",
    keywords: ['logistics', 'logistique', 'entrepot', 'stock', 'wms', 'preparation de commandes', '3pl'],
  },
  {
    id: 'global-freight',
    title: 'LVE Global Freight',
    category: 'services',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Global Freight couvre le fret et le transit international. La page met en avant les importations et exportations par voie aerienne, maritime ou routiere, ainsi que le dedouanement et un reseau d'agents mondial.",
    keywords: ['global freight', 'fret', 'international', 'import', 'export', 'dedouanement', 'maritime', 'aerien'],
  },
  {
    id: 'tailor-pack',
    title: 'LVE Tailor Pack',
    category: 'services',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Tailor Pack couvre le co-packing et le conditionnement. Le site cite l'etiquetage, le stickage, la constitution de lots promotionnels, le kitting, l'assemblage et le controle qualite. L'activite est presentee comme un levier de valeur ajoutee pour les produits.",
    keywords: ['tailor pack', 'copacking', 'co-packing', 'conditionnement', 'kitting', 'etiquetage', 'stickage'],
  },
  {
    id: 'parcel-delivery',
    title: 'LVE Parcel Delivery',
    category: 'services',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Parcel Delivery est l'offre messagerie express et distribution du dernier kilometre. Le site met en avant une couverture de tout le royaume, des livraisons B2B et B2C en 24h ou 48h, la gestion des retours, le contre-remboursement COD et le suivi POD digitalise.",
    keywords: ['parcel delivery', 'last mile', 'dernier kilometre', 'livraison', '24h', '48h', 'cod', 'retours', 'messagerie'],
  },
  {
    id: 'property-development',
    title: 'LVE Property Development',
    category: 'services',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Property Development se specialise dans le developpement et la gestion de projets immobiliers logistiques et industriels. Le site cite la conception et la construction d'entrepots modernes, de plateformes logistiques, de parcs d'activites industriels et de solutions immobilieres sur mesure.",
    keywords: ['property development', 'immobilier', 'entrepot', 'plateforme logistique', 'parcs d activites', 'built to suit'],
  },
  {
    id: 'sites',
    title: 'Sites et plateformes logistiques',
    category: 'infrastructure',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/apropos/nos-sites',
    content:
      "La page Nos Sites presente un maillage d'infrastructures au Maroc. Exemples: Bouskoura 40 000 m2 et 35 000 palettes; Mohammedia 10 000 m2 et 15 000 palettes; Oujda 2 500 m2 et 2 500 palettes; Tit Mellil 52 000 m2 et 60 000 palettes avec segments sec, froid, pharma, food, non food et fruits et legumes; Sidi Maarouf 1 130 m2 et 500 palettes, 100% pharma; Tanger 15 000 m2; Agadir 7 000 m2; Sale en livraison 11 000 m2; Marrakech en livraison 100 000 m2; Meknes 3 000 m2; Fes 1 500 m2.",
    keywords: ['sites', 'plateformes', 'entrepots', 'bouskoura', 'tit mellil', 'mohammedia', 'oujda', 'tanger', 'agadir', 'sale', 'marrakech', 'meknes', 'fes', 'pharma'],
  },
  {
    id: 'network',
    title: 'Reseau national et international',
    category: 'coverage',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/apropos/presentation',
    content:
      "Le site presente une couverture nationale complete grace a un reseau d'agences sur l'ensemble du territoire marocain, ainsi qu'une presence internationale mentionnant notamment le Maroc, la France, l'Espagne et la Belgique. L'idee cle est la proximite, la reactivite et la facilitation des flux logistiques internationaux.",
    keywords: ['reseau', 'couverture', 'maroc', 'france', 'espagne', 'belgique', 'international', 'agences'],
  },
  {
    id: 'quality',
    title: 'Qualite et certifications',
    category: 'quality',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/apropos/presentation',
    content:
      "Le site insiste sur l'engagement qualite et responsabilite de La Voie Express Group. Il mentionne des certifications et references telles que ISO, ONSSA, CNDP et ISO 14001 bilan carbone selon les sections de presentation. Si la question demande la liste exacte ou la version precise de chaque certification, il vaut mieux repondre avec prudence et signaler que l'intitule detaille affichable depend des pages du site.",
    keywords: ['qualite', 'certification', 'iso', 'onssa', 'cndp', 'bilan carbone'],
  },
  {
    id: 'contact',
    title: 'Coordonnees de contact',
    category: 'contact',
    sourceType: 'company',
    url: 'https://lavoieexpress.com/contact',
    content:
      "Les coordonnees affichees sur le site sont: adresse 19, rue Abou Bakr Ibnou Koutia, Casablanca 20250, Maroc; telephone +212 6 69 20 02 00; email Solutions@lavoieexpress.ma. La page contact invite aussi les visiteurs a demander un devis ou a poser leurs questions a l'equipe.",
    keywords: ['contact', 'telephone', 'email', 'adresse', 'casablanca', 'devis', 'solutions@lavoieexpress.ma', '+212'],
  },
]

const COMPANY_HINTS = [
  'la voie express',
  'voie express',
  'lavoieexpress',
  'lavoie express',
  'voiexpress',
  'voeiexpress',
  'voeiexpres',
  'lve group',
  'la voie express group',
  'lve',
  'bls',
  'h&s',
  'moncef belkhayat',
  'translines',
  'parcel delivery',
  'tailor pack',
  'global freight',
  'property development',
]

const FINETUNING_HINTS = [
  'messagerie',
  'livraison express',
  'transport routier national',
  'formulaire messagerie',
  'formulaire transport',
  'destinataires',
  'b2b',
  'b2c',
  'cod',
  'contre remboursement',
  'palette standard',
  'palette industrielle',
  'demi-palette',
  'plis',
  'documents',
  'tonnage',
  'temperature controlee',
  'groupage',
  'affretement',
  'ltl',
  'ftl',
  'wms',
  'tms',
  'erp',
  'edi',
  'shopify',
  'woocommerce',
  'magento',
  'jumia',
  'amazon',
  'noon',
]

const META_SCOPE_HINTS = [
  'base de connaissances',
  'connaissance integree',
  'connaissances integrees',
  'base integree',
  'finetuning',
  'fine tuning',
  'fine-tuning',
  'jeu d exemples',
  'exemples metier',
  'question de suivi',
  'questions de suivi',
  'historique de conversation',
  'contexte de conversation',
  'perimetre',
  'perimetres',
  'hors perimetre',
  'dans le perimetre',
]

const META_ALLOWED_TERMS = [
  'assistant',
  'base',
  'bases',
  'connaissance',
  'connaissances',
  'integree',
  'integrees',
  'finetuning',
  'fine',
  'tuning',
  'jeu',
  'jeux',
  'exemple',
  'exemples',
  'metier',
  'metiers',
  'question',
  'questions',
  'suivi',
  'historique',
  'conversation',
  'contexte',
  'contextuel',
  'perimetre',
  'perimetres',
  'hors',
  'limite',
  'limites',
  'scope',
  'source',
  'sources',
  'info',
  'infos',
  'information',
  'informations',
  'donnee',
  'donnees',
  'demande',
  'demander',
  'poser',
  'repondre',
  'reponse',
  'reponses',
  'refus',
  'refuser',
  'autorise',
  'autorises',
  'autorisee',
  'autorisees',
  'interdit',
  'interdits',
  'interdite',
  'interdites',
  'connaitre',
  'connais',
  'savez',
  'sais',
  'couvrir',
  'couvert',
  'couverte',
  'couvertes',
  'disponible',
  'disponibles',
]

const FOLLOW_UP_PREFIXES = [
  'et ',
  'et pour',
  'et sur',
  'qu en est il',
  'qu en est-il',
  'dans ce cas',
  'dans ce contexte',
  'pour ca',
  'pour cela',
  'sur ce point',
  'a ce sujet',
  'a ce propos',
  'peux tu preciser',
  'peux-tu preciser',
  'precise',
  'plus de details',
]

const FOLLOW_UP_REFERENCES = [
  'celui',
  'celle',
  'ce point',
  'ce sujet',
  'ce service',
  'ce formulaire',
  'cette offre',
  'ces services',
  'ses services',
  'ses offres',
  'leur nombre',
  'leurs',
  'cela',
  'ca',
]

const STOP_WORDS = new Set([
  'alors',
  'aussi',
  'avec',
  'avoir',
  'cela',
  'celle',
  'celles',
  'celui',
  'cependant',
  'cette',
  'comment',
  'comme',
  'dans',
  'depuis',
  'des',
  'donc',
  'elle',
  'elles',
  'entre',
  'etre',
  'font',
  'leur',
  'leurs',
  'mais',
  'meme',
  'merci',
  'moins',
  'nous',
  'notre',
  'pour',
  'pourquoi',
  'plus',
  'quel',
  'quelle',
  'quelles',
  'quels',
  'sans',
  'sera',
  'sont',
  'sur',
  'tout',
  'tous',
  'tres',
  'une',
  'vous',
  'votre',
  'cest',
  'quest',
  'quoi',
  'peux',
  'peut',
  'faire',
  'faut',
  'ainsi',
  'type',
  'types',
  'champ',
  'champs',
  'question',
  'questions',
  'formulaire',
  'formulaires',
  'informations',
  'information',
  'options',
  'option',
  'propose',
  'proposes',
  'disponible',
  'disponibles',
])

const GREETING_TERMS = [
  'bonjour',
  'bonsoir',
  'salut',
  'hello',
  'hi',
  'hey',
  'rebonjour',
  're',
  'cc',
  'coucou',
  'salam',
  'slm',
  'bjr',
]

const ASSISTANT_IDENTITY_TERMS = [
  'qui es tu',
  'qui es-tu',
  'tu es qui',
  'comment tu t appelles',
  'comment tu tappelles',
  'comment t appelles tu',
  'c est qui',
  'cest qui',
  'ton role',
  'ta mission',
  'ton objectif',
  'que fais tu',
  'que fais-tu',
  'presente toi',
  'presente-toi',
]

const ASSISTANT_MISSION_TERMS = [
  'ta mission',
  'ton role',
  'ton objectif',
  'que fais tu',
  'que fais-tu',
  'tu sers a quoi',
  'tu sers a quoi exactement',
]

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function tokenize(value: string) {
  return normalizeText(value)
    .split(/[^a-z0-9+]+/g)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token))
}

function compactText(value: string) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, '')
}

function buildKeywordsFromText(value: string, limit = 18) {
  return [...new Set(tokenize(value))].slice(0, limit)
}

function repairImportedText(value: string) {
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

function buildExampleTitle(question: string, category: string, index: number) {
  const normalizedCategory = category === 'messagerie' ? 'Messagerie' : category === 'transport' ? 'Transport' : 'Metier'
  const snippet = question.trim().replace(/\s+/g, ' ').slice(0, 64)
  return `Exemple ${index + 1} - ${normalizedCategory}: ${snippet}`
}

function inferExampleCategory(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('messagerie') || normalized.includes('livraison express') || normalized.includes('cod')) {
    return 'messagerie'
  }

  if (normalized.includes('transport routier national') || normalized.includes('camion') || normalized.includes('tonnage')) {
    return 'transport'
  }

  return 'metier'
}

function inferCompanyCategory(value: string) {
  const normalized = normalizeText(value)

  if (normalized.includes('translines') || normalized.includes('last mile') || normalized.includes('logistics')) {
    return 'services'
  }

  if (
    normalized.includes('global freight') ||
    normalized.includes('property development') ||
    normalized.includes('tailor pack')
  ) {
    return 'services'
  }

  if (normalized.includes('entrepot') || normalized.includes('plateforme') || normalized.includes('ville')) {
    return 'infrastructure'
  }

  if (normalized.includes('certification') || normalized.includes('iso') || normalized.includes('pharma')) {
    return 'quality'
  }

  if (normalized.includes('president') || normalized.includes('rse') || normalized.includes('esg')) {
    return 'governance'
  }

  return 'company'
}

function parseCompanyDataset(rawDataset: string): CompanyDatasetExample[] {
  return rawDataset
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const parsed = JSON.parse(line) as FinetuningDatasetLine
        const question = repairImportedText(
          parsed.messages?.find((message) => message.role === 'user')?.content?.trim() ?? '',
        )
        const answer = repairImportedText(
          parsed.messages?.find((message) => message.role === 'assistant')?.content?.trim() ?? '',
        )

        if (!question || !answer) {
          return []
        }

        return [{ question, answer }]
      } catch {
        return []
      }
    })
}

function resolveCompanyDatasetDocId(question: string, answer: string) {
  const normalized = normalizeText(`${question} ${answer}`)

  if (normalized.includes('atlas') || normalized.includes('qui es tu') || normalized.includes('ta mission')) {
    return 'atlas-identity'
  }
  if (normalized.includes('c est quoi la voie express group') || normalized.includes('positionnement strategique')) {
    return 'overview'
  }
  if (normalized.includes('depuis quand') || normalized.includes('historique')) {
    return 'history'
  }
  if (normalized.includes('chiffres cles') || normalized.includes('combien de collaborateurs')) {
    return 'figures'
  }
  if (normalized.includes('president')) {
    return 'leadership'
  }
  if (normalized.includes('h&s group') || normalized.includes('h&s')) {
    return 'hs-group'
  }
  if (normalized.includes('branches') || normalized.includes('filiales')) {
    return 'business-lines'
  }
  if (normalized.includes('translines')) {
    return 'translines'
  }
  if (normalized.includes('difference entre lve translines et lve last mile')) {
    return 'service-comparison'
  }
  if (normalized.includes('last mile') || normalized.includes('parcel delivery')) {
    return 'parcel-delivery'
  }
  if (normalized.includes('entrepots') || normalized.includes('surfaces') || normalized.includes('plateformes')) {
    return 'sites'
  }
  if (normalized.includes('stockage pharmaceutique')) {
    return 'pharma-storage'
  }
  if (normalized.includes('capacites de stockage') || normalized.includes('lve logistics')) {
    return 'logistics'
  }
  if (normalized.includes('tailor pack')) {
    return 'tailor-pack'
  }
  if (normalized.includes('global freight') || normalized.includes('services a l international')) {
    return 'global-freight'
  }
  if (normalized.includes('property development')) {
    return 'property-development'
  }
  if (normalized.includes('pourquoi choisir')) {
    return 'value-proposition'
  }
  if (normalized.includes('certification')) {
    return 'quality'
  }
  if (normalized.includes('systemes informatiques') || normalized.includes('erp') || normalized.includes('middleware')) {
    return 'systems'
  }
  if (normalized.includes('dans quelles villes') || normalized.includes('present ?')) {
    return 'network'
  }
  if (normalized.includes('secteurs d activite')) {
    return 'sectors'
  }
  if (normalized.includes('engagements rse') || normalized.includes('deliver for sustainability')) {
    return 'esg'
  }
  if (normalized.includes('e-commerce') || normalized.includes('marketplace')) {
    return 'ecommerce'
  }

  return null
}

function mergeKeywords(existingKeywords: string[], additions: string[]) {
  return [...new Set([...existingKeywords, ...additions])]
}

function shouldAppendCompanyContent(existingContent: string, additionalContent: string) {
  const normalizedExisting = normalizeText(existingContent)
  const normalizedAdditional = normalizeText(additionalContent)

  if (!normalizedAdditional || normalizedExisting.includes(normalizedAdditional)) {
    return false
  }

  const additionalTokens = [...new Set(tokenize(additionalContent))]
  if (additionalTokens.length === 0) {
    return false
  }

  const existingTokenSet = new Set(tokenize(existingContent))
  const overlapCount = additionalTokens.filter((token) => existingTokenSet.has(token)).length
  const overlapRatio = overlapCount / additionalTokens.length

  return overlapRatio < 0.82
}

function buildCompanyDatasetTitle(question: string) {
  const snippet = question.trim().replace(/\s+/g, ' ').slice(0, 64)
  return `Info societe: ${snippet}`
}

function mergeCompanyDatasetKnowledge(baseDocs: KnowledgeDoc[], datasetExamples: CompanyDatasetExample[]) {
  const docs = baseDocs.map((doc) => ({
    ...doc,
    keywords: [...doc.keywords],
  }))

  for (const example of datasetExamples) {
    const targetId = resolveCompanyDatasetDocId(example.question, example.answer)
    const mergedKeywords = buildKeywordsFromText(`${example.question} ${example.answer}`)

    if (!targetId) {
      docs.push({
        id: `company-dataset-${docs.length + 1}`,
        title: buildCompanyDatasetTitle(example.question),
        category: inferCompanyCategory(`${example.question} ${example.answer}`),
        sourceType: 'company',
        content: example.answer,
        keywords: mergedKeywords,
      })
      continue
    }

    const docIndex = docs.findIndex((doc) => doc.id === targetId)
    if (docIndex === -1) {
      docs.push({
        id: targetId,
        title: buildCompanyDatasetTitle(example.question),
        category: inferCompanyCategory(`${example.question} ${example.answer}`),
        sourceType: 'company',
        content: example.answer,
        keywords: mergedKeywords,
      })
      continue
    }

    const existingDoc = docs[docIndex]
    docs[docIndex] = {
      ...existingDoc,
      content: shouldAppendCompanyContent(existingDoc.content, example.answer)
        ? `${existingDoc.content}\nInformations complementaires: ${example.answer}`
        : existingDoc.content,
      keywords: mergeKeywords(existingDoc.keywords, mergedKeywords),
    }
  }

  return docs
}

function parseFinetuningDataset(rawDataset: string): KnowledgeDoc[] {
  return rawDataset
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line, index) => {
      try {
        const parsed = JSON.parse(line) as FinetuningDatasetLine
        const userMessage = repairImportedText(
          parsed.messages?.find((message) => message.role === 'user')?.content?.trim() ?? '',
        )
        const assistantMessage = repairImportedText(
          parsed.messages?.find((message) => message.role === 'assistant')?.content?.trim() ?? '',
        )

        if (!userMessage || !assistantMessage) {
          return []
        }

        const category = inferExampleCategory(`${userMessage} ${assistantMessage}`)

        return [
          {
            id: `finetuning-${index + 1}`,
            title: buildExampleTitle(userMessage, category, index),
            category,
            sourceType: 'finetuning' as const,
            content: `Question type: ${userMessage}\nReponse de reference: ${assistantMessage}`,
            keywords: buildKeywordsFromText(`${userMessage} ${assistantMessage}`),
          },
        ]
      } catch {
        return []
      }
    })
}

const COMPANY_DATASET_EXAMPLES = parseCompanyDataset(companyDatasetRaw)
const COMPANY_KNOWLEDGE = mergeCompanyDatasetKnowledge(BASE_COMPANY_KNOWLEDGE, COMPANY_DATASET_EXAMPLES)
const FINETUNING_KNOWLEDGE = parseFinetuningDataset(finetuningDatasetRaw)
const KNOWLEDGE_BASE = [
  ...COMPANY_KNOWLEDGE,
  ...FINETUNING_KNOWLEDGE,
  ...MESSAGERIE_RAG_KNOWLEDGE,
  ...FREIGHT_RAG_KNOWLEDGE,
  ...TRANSPORT_NATIONAL_RAG_KNOWLEDGE,
]
const SCOPED_HINTS = [...COMPANY_HINTS, ...FINETUNING_HINTS, ...MESSAGERIE_HINTS, ...FREIGHT_HINTS, ...TRANSPORT_NATIONAL_HINTS]
const SCOPE_VOCABULARY = new Set(KNOWLEDGE_BASE.flatMap((doc) => tokenize(`${doc.title} ${doc.category} ${doc.content} ${doc.keywords.join(' ')}`)))
const META_ALLOWED_VOCABULARY = new Set([...META_ALLOWED_TERMS, ...META_SCOPE_HINTS].flatMap((value) => tokenize(value)))

function hasScopeHint(value: string) {
  const normalized = normalizeText(value)
  const compact = compactText(value)

  if (SCOPED_HINTS.some((hint) => normalized.includes(normalizeText(hint)) || compact.includes(compactText(hint)))) {
    return true
  }

  const compactVariants = ['lavoieexpress', 'voieexpress', 'voiexpress', 'voeiexpress', 'voeiexpres']
  return compactVariants.some((variant) => compact.includes(variant))
}

function hasMetaScopeHint(value: string) {
  const normalized = normalizeText(value)
  const compact = compactText(value)

  return META_SCOPE_HINTS.some((hint) => normalized.includes(normalizeText(hint)) || compact.includes(compactText(hint)))
}

function isGreetingMessage(value: string) {
  const normalized = normalizeText(value).trim()
  const greetingDetected = GREETING_TERMS.some((term) => normalized === term || normalized.startsWith(`${term} `))

  if (!greetingDetected) {
    return false
  }

  return tokenize(value).length <= 6
}

function isAssistantIdentityQuestion(value: string) {
  const normalized = normalizeText(value)
  return ASSISTANT_IDENTITY_TERMS.some((term) => normalized.includes(normalizeText(term)))
}

function isAssistantMissionQuestion(value: string) {
  const normalized = normalizeText(value)
  return ASSISTANT_MISSION_TERMS.some((term) => normalized.includes(normalizeText(term)))
}

function countPhraseMatches(haystack: string, phrase: string) {
  if (!phrase || phrase.length < 3) {
    return 0
  }

  const matches = haystack.match(new RegExp(`\\b${escapeRegex(phrase)}\\b`, 'g'))
  return matches?.length ?? 0
}

function scoreDoc(doc: KnowledgeDoc, queryText: string): KnowledgeSearchResult {
  const normalizedDoc = normalizeText(`${doc.title} ${doc.category} ${doc.content} ${doc.keywords.join(' ')}`)
  const normalizedQuery = normalizeText(queryText)
  const queryTokens = [...new Set(tokenize(queryText))]

  let score = 0
  let matchCount = 0

  for (const keyword of doc.keywords) {
    const normalizedKeyword = normalizeText(keyword)
    if (normalizedQuery.includes(normalizedKeyword)) {
      score += normalizedKeyword.includes(' ') ? 7 : 4
      matchCount += 1
    }
  }

  for (const token of queryTokens) {
    const matches = countPhraseMatches(normalizedDoc, token)
    if (matches > 0) {
      score += token.length >= 6 ? 2 : 1
      matchCount += 1
    }
  }

  for (let index = 0; index < queryTokens.length - 1; index += 1) {
    const bigram = `${queryTokens[index]} ${queryTokens[index + 1]}`
    if (bigram.length >= 7 && normalizedDoc.includes(bigram)) {
      score += 3
      matchCount += 1
    }
  }

  if (normalizedQuery.includes(normalizeText(doc.title))) {
    score += 5
    matchCount += 1
  }

  return {
    doc,
    score,
    matchCount,
  }
}

function hasStrongKnowledgeMatch(result?: KnowledgeSearchResult) {
  return !!result && (result.score >= 6 || (result.score >= 4 && result.matchCount >= 2))
}

function isSafeMetaScopeQuestion(value: string) {
  if (!hasMetaScopeHint(value)) {
    return false
  }

  const outOfMetaVocabularyTokens = tokenize(value).filter(
    (token) => !META_ALLOWED_VOCABULARY.has(token) && !SCOPE_VOCABULARY.has(token),
  )

  return outOfMetaVocabularyTokens.length === 0
}

function isLikelyFollowUpQuestion(value: string) {
  const normalized = normalizeText(value).trim()
  const queryTokens = tokenize(value)
  const isShortFollowUp = queryTokens.length > 0 && queryTokens.length <= 6
  const hasFollowUpPrefix = FOLLOW_UP_PREFIXES.some((prefix) => normalized.startsWith(prefix))
  const hasReferenceCue = FOLLOW_UP_REFERENCES.some((reference) => normalized.includes(reference))

  return isShortFollowUp && (hasFollowUpPrefix || hasReferenceCue || queryTokens.length <= 3)
}

function isScopedQuestion(value: string) {
  if (isGreetingMessage(value) || isAssistantIdentityQuestion(value) || isAssistantMissionQuestion(value)) {
    return {
      rankedDocs: KNOWLEDGE_BASE.filter((doc) => doc.id === 'atlas-identity').map((doc) => ({
        doc,
        score: 99,
        matchCount: 1,
      })),
      isInScope: true,
    }
  }

  const rankedDocs = KNOWLEDGE_BASE.map((doc) => scoreDoc(doc, value))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score
      }

      return right.matchCount - left.matchCount
    })

  return {
    rankedDocs,
    isInScope: hasScopeHint(value) || isSafeMetaScopeQuestion(value) || hasStrongKnowledgeMatch(rankedDocs[0]),
  }
}

function buildRetrievalQuery(currentQuestion: string, history: ChatMessage[]) {
  const recentScopedUserTurns = history
    .filter((message) => message.role === 'user')
    .filter((message) => isScopedQuestion(message.content).isInScope)
    .slice(-3)
    .map((message) => message.content)
    .join(' ')

  return `${recentScopedUserTurns} ${currentQuestion}`.trim()
}

function formatKnowledgeDoc(doc: KnowledgeDoc) {
  if (doc.sourceType === 'company') {
    return `[Source societe] ${doc.title}${doc.url ? ` (${doc.url})` : ''}\n${doc.content}`
  }
  if (doc.sourceType === 'messagerie_rag') {
    return `[Procedure messagerie] ${doc.title}\n${doc.content}`
  }
  if (doc.sourceType === 'freight_rag') {
    return `[Procedure freight] ${doc.title}\n${doc.content}`
  }
  if (doc.sourceType === 'transport_national_rag') {
    return `[Procedure transport national] ${doc.title}\n${doc.content}`
  }
  return `[Exemple metier] ${doc.title}\n${doc.content}`
}

function hasExplicitMessagerieSignal(content: string) {
  const normalized = normalizeText(content)

  return (
    normalized.includes('messagerie') ||
    normalized.includes('messagerie express') ||
    normalized.includes('service de messagerie') ||
    normalized.includes('service messagerie') ||
    normalized.includes('livraison express') ||
    normalized.includes('parcel delivery')
  )
}

function hasExplicitFreightSignal(content: string) {
  const normalized = normalizeText(content)

  return (
    normalized.includes('freight') ||
    normalized.includes('fret international') ||
    normalized.includes('transport international') ||
    normalized.includes('global freight') ||
    normalized.includes('transit douanier') ||
    normalized.includes('dedouanement') ||
    normalized.includes('commissionnaire') ||
    normalized.includes('porte a porte')
  )
}

function hasExplicitTransportNationalSignal(content: string) {
  const normalized = normalizeText(content)

  return (
    normalized.includes('transport routier nation') ||
    normalized.includes('service de transport routier nation') ||
    normalized.includes('service transport routier nation') ||
    normalized.includes('transport national') ||
    normalized.includes('translines')
  )
}

function classifyServiceSignal(content: string): ActiveService {
  const hasExplicitMessagerie = hasExplicitMessagerieSignal(content)
  const hasExplicitFreight = hasExplicitFreightSignal(content)
  const hasExplicitTransportNational = hasExplicitTransportNationalSignal(content)

  const explicitSignals = [
    hasExplicitMessagerie ? 'messagerie' : null,
    hasExplicitFreight ? 'freight' : null,
    hasExplicitTransportNational ? 'transport_national' : null,
  ].filter((value): value is Exclude<ActiveService, null> => value !== null)

  if (explicitSignals.length === 1) {
    return explicitSignals[0]
  }

  if (explicitSignals.length > 1) {
    return null
  }

  const isMessagerie = isMessagerieTopicReference(content)
  const isFreight = isFreightTopicReference(content)
  // Transport national check: must not look like international freight
  const isTransportNational =
    (isTransportNationalTopicReference(content) || hasExplicitTransportNationalSignal(content)) &&
    !content.toLowerCase().includes('international') &&
    !content.toLowerCase().includes('import') &&
    !content.toLowerCase().includes('export')

  const signalCount = [isMessagerie, isFreight, isTransportNational].filter(Boolean).length

  // Ambiguous (multiple signals or none) → no clear classification
  if (signalCount !== 1) return null

  if (isMessagerie) return 'messagerie'
  if (isFreight) return 'freight'
  if (isTransportNational) return 'transport_national'
  return null
}

function resolveActiveServiceContext(currentQuestion: string, history: ChatMessage[]): ActiveService {
  // Determine the service established in prior messages (exclude current — the last user msg)
  // Scan ALL prior messages — qualification flows can run 15+ turns deep so a fixed window loses the trigger
  const priorUserMessages = history
    .filter((message) => message.role === 'user')
    .slice(0, -1)

  let historyService: ActiveService = null
  for (let index = priorUserMessages.length - 1; index >= 0; index -= 1) {
    const signal = classifyServiceSignal(priorUserMessages[index].content)
    if (signal) {
      historyService = signal
      break
    }
  }

  const currentSignal = classifyServiceSignal(currentQuestion)

  // No clear signal in current message → stick with history
  if (!currentSignal) return historyService

  // Current message has a clear signal but it differs from established history
  if (historyService && currentSignal !== historyService) {
    // Short data answers (≤ 5 words) are unlikely to be explicit service-change requests
    const wordCount = currentQuestion.trim().split(/\s+/).length
    if (wordCount <= 5) return historyService
  }

  return currentSignal ?? historyService
}

function getServiceScopedHistory(history: ChatMessage[], activeService: ActiveService) {
  if (!activeService) return history

  // Find the most recent user message that explicitly triggered the CURRENT service.
  // Starting from that message ensures that when switching services (e.g. TN → Freight),
  // the previous service's data answers are excluded from the new flow's extractFlowState.
  let startIndex = 0
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index]
    if (message.role !== 'user') continue
    if (classifyServiceSignal(message.content) === activeService) {
      startIndex = index
      break
    }
  }

  return history.slice(startIndex)
}

function shouldIncludeDocForService(doc: KnowledgeDoc, activeService: ActiveService) {
  if (!activeService) return true

  if (doc.sourceType === 'company') {
    if (activeService === 'messagerie') return doc.id !== 'global-freight' && doc.id !== 'translines'
    if (activeService === 'freight') return doc.id !== 'parcel-delivery' && doc.id !== 'translines'
    if (activeService === 'transport_national') return doc.id !== 'global-freight' && doc.id !== 'parcel-delivery'
  }

  if (doc.sourceType === 'messagerie_rag') return activeService === 'messagerie'
  if (doc.sourceType === 'freight_rag') return activeService === 'freight'
  if (doc.sourceType === 'transport_national_rag') return activeService === 'transport_national'

  if (doc.sourceType === 'finetuning') {
    if (activeService === 'messagerie') return doc.category === 'messagerie' || doc.category === 'metier'
    return doc.category === 'metier'
  }

  return true
}

export function resolveDirectAssistantReply(currentQuestion: string, history: ChatMessage[]) {
  const normalized = normalizeText(currentQuestion)
  const activeService = resolveActiveServiceContext(currentQuestion, history)
  const hasServiceSignal =
    hasExplicitMessagerieSignal(normalized) ||
    hasExplicitFreightSignal(normalized) ||
    hasExplicitTransportNationalSignal(normalized)
  const asksIdentity = isAssistantIdentityQuestion(currentQuestion) && !hasServiceSignal
  const asksMission = isAssistantMissionQuestion(currentQuestion) && !hasServiceSignal
  const isSimpleGreeting =
    isGreetingMessage(currentQuestion) &&
    !hasServiceSignal

  if (asksMission) {
    return ASSISTANT_MISSION_REPLY
  }

  if (asksIdentity) {
    return ASSISTANT_IDENTITY_REPLY
  }

  if (isSimpleGreeting && activeService === null) {
    return ASSISTANT_GREETING_REPLY
  }

  return null
}

export function buildKnowledgeContext(currentQuestion: string, history: ChatMessage[]): CompanyContextResult | null {
  // Compute active service first — needed both for the scope gate and for guidance building
  const activeService = resolveActiveServiceContext(currentQuestion, history)

  const directScopeCheck = isScopedQuestion(currentQuestion)
  const canUseScopedFollowUp =
    !directScopeCheck.isInScope &&
    isLikelyFollowUpQuestion(currentQuestion) &&
    history
      .filter((message) => message.role === 'user')
      .slice(-3)
      .some((message) => isScopedQuestion(message.content).isInScope)
  // Short data answers ("5T", "entre 15-25", "oui", single words) don't match scope hints —
  // allow them through when we're already inside an established qualification flow
  const isInActiveQualificationFlow =
    activeService !== null &&
    history
      .filter((m) => m.role === 'user')
      .slice(-5)
      .some((m) => isScopedQuestion(m.content).isInScope)

  if (!directScopeCheck.isInScope && !canUseScopedFollowUp && !isInActiveQualificationFlow) {
    return null
  }
  const scopedHistory = getServiceScopedHistory(history, activeService)
  const retrievalHistory = activeService ? scopedHistory : history
  const retrievalQuery = canUseScopedFollowUp ? buildRetrievalQuery(currentQuestion, retrievalHistory) : currentQuestion
  const messagerieGuidance =
    activeService === 'messagerie' ? buildMessagerieFlowGuidance(currentQuestion, retrievalHistory) : null
  const freightGuidance =
    activeService === 'freight' ? buildFreightFlowGuidance(currentQuestion, retrievalHistory) : null
  const transportNationalGuidance =
    activeService === 'transport_national'
      ? buildTransportNationalFlowGuidance(currentQuestion, retrievalHistory)
      : null
  const activeFlowGuidance = messagerieGuidance ?? freightGuidance ?? transportNationalGuidance
  const eligibleDocs = KNOWLEDGE_BASE.filter((doc) => shouldIncludeDocForService(doc, activeService))
  const rankedDocs = eligibleDocs
    .map((doc) => scoreDoc(doc, retrievalQuery))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score
      return right.matchCount - left.matchCount
    })

  const fallbackDocs = COMPANY_KNOWLEDGE.filter((doc) => doc.id === 'overview' || doc.id === 'contact').slice(0, 2)
  const selectedDocs = [
    ...(rankedDocs.length > 0 ? rankedDocs.slice(0, 6).map((entry) => entry.doc) : fallbackDocs),
    ...((activeFlowGuidance?.priorityDocIds ?? [])
      .map((priorityId) => eligibleDocs.find((doc) => doc.id === priorityId))
      .filter((doc): doc is KnowledgeDoc => Boolean(doc))),
  ].filter((doc, index, docs) => docs.findIndex((entry) => entry.id === doc.id) === index)

  const companyDocs = selectedDocs.filter((doc) => doc.sourceType === 'company').slice(0, 4)
  const finetuningDocs = selectedDocs.filter((doc) => doc.sourceType === 'finetuning').slice(0, 4)
  const messagerieDocs = selectedDocs.filter((doc) => doc.sourceType === 'messagerie_rag').slice(0, 4)
  const freightDocs = selectedDocs.filter((doc) => doc.sourceType === 'freight_rag').slice(0, 4)
  const transportNationalDocs = selectedDocs.filter((doc) => doc.sourceType === 'transport_national_rag').slice(0, 4)

  const contextParts = [
    'Perimetre de reponse obligatoire.',
    "Tu es un assistant strictement limite aux informations integrees sur La Voie Express Group et aux exemples metier internes relies aux formulaires.",
    "Tu dois repondre uniquement a partir du contexte fourni ci-dessous. N'invente pas et ne complete pas avec des connaissances generales.",
    "Pour une simple salutation, une presentation d'Atlas ou une question sur sa mission, reponds brievement et naturellement, sans declencher un refus hors perimetre.",
    "Si la question porte sur ce perimetre mais qu'une precision manque dans le contexte, dis clairement que l'information n'est pas disponible dans la base integree.",
    "Si l'utilisateur demande ce qui est hors perimetre, reste general et decris seulement le type de sujets autorises ou non autorises sans citer de sujet externe, sans donner d'exemple hors sujet et sans detailler un cas reel externe.",
    "Si la demande s'eloigne de La Voie Express, de ses activites, de ses services ou des exemples metier integres, reoriente poliment et brievement vers ce perimetre.",
    '',
  ]

  if (activeService === 'messagerie') {
    contextParts.push('Service actif: Messagerie & Livraison Express.')
    contextParts.push("Ne melange pas ce flux avec Freight ou Transport National tant que l'utilisateur ne change pas explicitement de service.")
    contextParts.push('')
  }

  if (activeService === 'freight') {
    contextParts.push('Service actif: Freight & Transport International.')
    contextParts.push("Ne melange pas ce flux avec la Messagerie ou le Transport National tant que l'utilisateur ne change pas explicitement de service.")
    contextParts.push('')
  }

  if (activeService === 'transport_national') {
    contextParts.push('Service actif: Transport Routier National (LVE Translines).')
    contextParts.push("Ne melange pas ce flux avec la Messagerie ou le Freight International tant que l'utilisateur ne change pas explicitement de service.")
    contextParts.push('')
  }

  if (messagerieGuidance) {
    contextParts.push('Regles operationnelles messagerie:')
    contextParts.push(messagerieGuidance.instructionBlock)
    contextParts.push('')
  }

  if (freightGuidance) {
    contextParts.push('Regles operationnelles freight:')
    contextParts.push(freightGuidance.instructionBlock)
    contextParts.push('')
  }

  if (transportNationalGuidance) {
    contextParts.push('Regles operationnelles transport national:')
    contextParts.push(transportNationalGuidance.instructionBlock)
    contextParts.push('')
  }

  if (companyDocs.length > 0) {
    contextParts.push('Connaissances societe pertinentes:')
    contextParts.push(...companyDocs.map((doc) => formatKnowledgeDoc(doc)))
    contextParts.push('')
  }

  if (finetuningDocs.length > 0) {
    contextParts.push('Exemples metier pertinents:')
    contextParts.push(...finetuningDocs.map((doc) => formatKnowledgeDoc(doc)))
    contextParts.push('')
  }

  if (messagerieDocs.length > 0) {
    contextParts.push('Procedures messagerie pertinentes:')
    contextParts.push(...messagerieDocs.map((doc) => formatKnowledgeDoc(doc)))
    contextParts.push('')
  }

  if (freightDocs.length > 0) {
    contextParts.push('Procedures freight pertinentes:')
    contextParts.push(...freightDocs.map((doc) => formatKnowledgeDoc(doc)))
    contextParts.push('')
  }

  if (transportNationalDocs.length > 0) {
    contextParts.push('Procedures transport national pertinentes:')
    contextParts.push(...transportNationalDocs.map((doc) => formatKnowledgeDoc(doc)))
  }

  return {
    contextBlock: contextParts.join('\n'),
    sources: selectedDocs.map((doc) => ({
      title: doc.title,
      url: doc.url,
      sourceType: doc.sourceType,
    })),
  }
}
