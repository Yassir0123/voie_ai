import type { ChatMessage } from './groq'

interface CompanyKnowledgeDoc {
  id: string
  title: string
  category: string
  url: string
  content: string
  keywords: string[]
}

interface CompanyContextResult {
  contextBlock: string
  sources: Array<Pick<CompanyKnowledgeDoc, 'title' | 'url'>>
}

const COMPANY_KNOWLEDGE: CompanyKnowledgeDoc[] = [
  {
    id: 'overview',
    title: 'Presentation du groupe',
    category: 'company',
    url: 'https://lavoieexpress.com/apropos/presentation',
    content:
      "La Voie Express Group est un groupe logistique marocain structure autour d'une offre globale et integree, issu du rapprochement strategique entre Buildings & Logistic Services (BLS) et La Voie Express. Le groupe est filiale de H&S Group et se positionne comme full logistic services provider couvrant la chaine logistique du fret international jusqu'au dernier kilometre. Le site met en avant plus de 25 annees d'experience, une presence nationale et internationale, et un modele centre sur l'excellence operationnelle, la fiabilite et la proximite client.",
    keywords: ['la voie express', 'lve', 'bls', 'h&s group', 'groupe', 'presentation', 'qui sommes-nous', 'full logistics service provider'],
  },
  {
    id: 'figures',
    title: 'Chiffres cles',
    category: 'company',
    url: 'https://lavoieexpress.com/',
    content:
      "Le site mentionne notamment 26+ annees d'experience, 50+ agences au Maroc, 1500+ vehicules et 3000+ collaborateurs sur la page d'accueil. D'autres pages donnent des chiffres differents selon le contexte, par exemple plus de 42 agences et plateformes, 650 camions ou plus de 600 000 m2 de surface de stockage exploitable. Quand une question porte sur les chiffres, il faut signaler qu'ils peuvent varier selon la page ou le perimetre presente.",
    keywords: ['chiffres', 'agences', 'vehicules', 'collaborateurs', 'camions', 'surface', 'stockage', 'experience'],
  },
  {
    id: 'history',
    title: 'Historique et dates cles',
    category: 'history',
    url: 'https://lavoieexpress.com/apropos/historique',
    content:
      "La page historique indique 1997 pour la creation du metier Messagerie & Express a Casablanca. Elle presente ensuite 2000 pour la structuration de la distribution nationale. En 2011, le groupe structure plusieurs activites: Logistics & 3PL, Tailor Pack & Product Customization, Property Development, ainsi qu'Asset & Property Management. En 2024, Global Freight est cree via l'integration de Marbar Logistics. Certaines pages institutionnelles parlent aussi d'un leadership depuis 1998: il faut donc distinguer l'historique detaille de la communication de marque.",
    keywords: ['historique', 'histoire', 'creation', '1997', '1998', '2000', '2011', '2024', 'marbar logistics'],
  },
  {
    id: 'governance',
    title: 'Gouvernance',
    category: 'governance',
    url: 'https://lavoieexpress.com/apropos/gouvernance',
    content:
      "La gouvernance est presentee comme fondee sur la transparence, l'integrite et l'amelioration continue. La page mentionne un conseil d'administration et plusieurs comites d'experts. Sont cites notamment le Comite Executif pour la gestion quotidienne et la mise en oeuvre de la strategie, le Comite d'audit pour la surveillance des processus financiers et des controles internes, le Comite d'investissement pour la strategie d'investissement et le suivi des risques, ainsi qu'un Comite ESG et Remuneration.",
    keywords: ['gouvernance', 'direction', 'management', 'comite executif', 'audit', 'investissement', 'esg', 'remuneration'],
  },
  {
    id: 'leadership',
    title: 'Leadership et presidence',
    category: 'leadership',
    url: 'https://lavoieexpress.com/',
    content:
      "La page d'accueil affiche Moncef Belkhayat comme President de La Voie Express Group. Son message insiste sur la convergence entre BLS et La Voie Express, sur la construction d'un acteur logistique integre de reference au Maroc et sur une logistique moderne, responsable et alignee avec les standards internationaux.",
    keywords: ['president', 'moncef belkhayat', 'leadership', 'mot du president'],
  },
  {
    id: 'translines',
    title: 'LVE Translines',
    category: 'services',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Translines couvre le transport routier au Maroc et l'affretement. La page met en avant une flotte diversifiee de 5 tonnes a 25 tonnes, le transport national complet FTL, la tracabilite temps reel et des equipes dediees. C'est l'offre orientee transport et affretement.",
    keywords: ['translines', 'transport', 'affretement', 'ftl', 'flotte', 'camion'],
  },
  {
    id: 'logistics',
    title: 'LVE Logistics',
    category: 'services',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Logistics est l'activite entreposage et gestion de stock. Le site parle de plus de 600 000 m2 d'entrepots, de gestion WMS integree, de preparation de commandes et d'inventaires cycliques. L'offre vise l'optimisation de la chaine d'approvisionnement de la reception jusqu'a l'expedition.",
    keywords: ['logistics', 'logistique', 'entrepot', 'stock', 'wms', 'preparation de commandes', '3pl'],
  },
  {
    id: 'global-freight',
    title: 'LVE Global Freight',
    category: 'services',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Global Freight couvre le fret et le transit international. La page met en avant les importations et exportations par voie aerienne, maritime ou routiere, ainsi que le dedouanement et un reseau d'agents mondial.",
    keywords: ['global freight', 'fret', 'international', 'import', 'export', 'dedouanement', 'maritime', 'aerien'],
  },
  {
    id: 'tailor-pack',
    title: 'LVE Tailor Pack',
    category: 'services',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Tailor Pack couvre le co-packing et le conditionnement. Le site cite l'etiquetage, le stickage, la constitution de lots promotionnels, le kitting, l'assemblage et le controle qualite. L'activite est presentee comme un levier de valeur ajoutee pour les produits.",
    keywords: ['tailor pack', 'copacking', 'co-packing', 'conditionnement', 'kitting', 'etiquetage', 'stickage'],
  },
  {
    id: 'parcel-delivery',
    title: 'LVE Parcel Delivery',
    category: 'services',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Parcel Delivery est l'offre messagerie express et distribution du dernier kilometre. Le site met en avant une couverture de tout le royaume, des livraisons B2B et B2C en 24h ou 48h, la gestion des retours, le contre-remboursement COD et le suivi POD digitalise.",
    keywords: ['parcel delivery', 'last mile', 'dernier kilometre', 'livraison', '24h', '48h', 'cod', 'retours', 'messagerie'],
  },
  {
    id: 'property-development',
    title: 'LVE Property Development',
    category: 'services',
    url: 'https://lavoieexpress.com/metiers',
    content:
      "LVE Property Development se specialise dans le developpement et la gestion de projets immobiliers logistiques et industriels. Le site cite la conception et la construction d'entrepots modernes, de plateformes logistiques, de parcs d'activites industriels et de solutions immobilieres sur mesure.",
    keywords: ['property development', 'immobilier', 'entrepot', 'plateforme logistique', 'parcs d activites', 'built to suit'],
  },
  {
    id: 'sites',
    title: 'Sites et plateformes logistiques',
    category: 'infrastructure',
    url: 'https://lavoieexpress.com/apropos/nos-sites',
    content:
      "La page Nos Sites presente un maillage d'infrastructures au Maroc. Exemples: Bouskoura 40 000 m2 et 35 000 palettes; Mohammedia 10 000 m2 et 15 000 palettes; Oujda 2 500 m2 et 2 500 palettes; Tit Mellil 52 000 m2 et 60 000 palettes avec segments sec, froid, pharma, food, non food et fruits et legumes; Sidi Maarouf 1 130 m2 et 500 palettes, 100% pharma; Tanger 15 000 m2; Agadir 7 000 m2; Sale en livraison 11 000 m2; Marrakech en livraison 100 000 m2; Meknes 3 000 m2; Fes 1 500 m2.",
    keywords: ['sites', 'plateformes', 'entrepots', 'bouskoura', 'tit mellil', 'mohammedia', 'oujda', 'tanger', 'agadir', 'sale', 'marrakech', 'meknes', 'fes', 'pharma'],
  },
  {
    id: 'network',
    title: 'Reseau national et international',
    category: 'coverage',
    url: 'https://lavoieexpress.com/apropos/presentation',
    content:
      "Le site presente une couverture nationale complete grace a un reseau d'agences sur l'ensemble du territoire marocain, ainsi qu'une presence internationale mentionnant notamment le Maroc, la France, l'Espagne et la Belgique. L'idee cle est la proximite, la reactivite et la facilitation des flux logistiques internationaux.",
    keywords: ['reseau', 'couverture', 'maroc', 'france', 'espagne', 'belgique', 'international', 'agences'],
  },
  {
    id: 'quality',
    title: 'Qualite et certifications',
    category: 'quality',
    url: 'https://lavoieexpress.com/apropos/presentation',
    content:
      "Le site insiste sur l'engagement qualite et responsabilite de La Voie Express Group. Il mentionne des certifications et references telles que ISO, ONSSA, CNDP et ISO 14001 bilan carbone selon les sections de presentation. Si la question demande la liste exacte ou la version precise de chaque certification, il vaut mieux repondre avec prudence et signaler que l'intitule detaille affichable depend des pages du site.",
    keywords: ['qualite', 'certification', 'iso', 'onssa', 'cndp', 'bilan carbone'],
  },
  {
    id: 'contact',
    title: 'Coordonnees de contact',
    category: 'contact',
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
    .filter((token) => token.length >= 3)
}

function compactText(value: string) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, '')
}

function isLikelyCompanyQuestion(value: string) {
  const normalized = normalizeText(value)
  const compact = compactText(value)

  if (COMPANY_HINTS.some((hint) => normalized.includes(normalizeText(hint)) || compact.includes(compactText(hint)))) {
    return true
  }

  const compactVariants = ['lavoieexpress', 'voieexpress', 'voiexpress', 'voeiexpress', 'voeiexpres']
  return compactVariants.some((variant) => compact.includes(variant))
}

function scoreDoc(doc: CompanyKnowledgeDoc, queryText: string) {
  const normalizedDoc = normalizeText(`${doc.title} ${doc.category} ${doc.content} ${doc.keywords.join(' ')}`)
  const normalizedQuery = normalizeText(queryText)
  const queryTokens = tokenize(queryText)

  let score = 0

  for (const keyword of doc.keywords) {
    const normalizedKeyword = normalizeText(keyword)
    if (normalizedQuery.includes(normalizedKeyword)) {
      score += normalizedKeyword.includes(' ') ? 6 : 4
    }
  }

  for (const token of queryTokens) {
    const matches = normalizedDoc.match(new RegExp(`\\b${escapeRegex(token)}\\b`, 'g'))
    if (matches?.length) {
      score += Math.min(matches.length, 3)
    }
  }

  if (normalizedQuery.includes(normalizeText(doc.title))) {
    score += 5
  }

  return score
}

function buildRetrievalQuery(currentQuestion: string, history: ChatMessage[]) {
  const recentUserTurns = history
    .filter((message) => message.role === 'user')
    .slice(-3)
    .map((message) => message.content)
    .join(' ')

  return `${recentUserTurns} ${currentQuestion}`.trim()
}

export function buildCompanyContext(currentQuestion: string, history: ChatMessage[]): CompanyContextResult | null {
  const retrievalQuery = buildRetrievalQuery(currentQuestion, history)
  const companyHintMatched = isLikelyCompanyQuestion(retrievalQuery)

  const rankedDocs = COMPANY_KNOWLEDGE.map((doc) => ({
    doc,
    score: scoreDoc(doc, retrievalQuery),
  }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)

  const topScore = rankedDocs[0]?.score ?? 0
  const shouldUseCompanyKnowledge = companyHintMatched || topScore >= 4

  if (!shouldUseCompanyKnowledge) {
    return null
  }

  const selectedDocs = (rankedDocs.length > 0
    ? rankedDocs.slice(0, 4).map((entry) => entry.doc)
    : COMPANY_KNOWLEDGE.filter((doc) => doc.id === 'overview' || doc.id === 'contact').slice(0, 2))
  const contextBlock = [
    "Contexte fiable et prioritaire sur La Voie Express Group, construit a partir du site officiel fourni par l'utilisateur.",
    "Si la question concerne La Voie Express, tu dois prioriser uniquement les informations ci-dessous et ne pas les contredire avec des connaissances generales ou des suppositions.",
    "Information cle a respecter: La Voie Express Group est presentee sur le site comme un groupe logistique marocain, filiale de H&S Group, et non comme une entreprise ferroviaire francaise.",
    "Utilise ce contexte uniquement si la question concerne La Voie Express, ses services, ses sites, ses coordonnees ou son organisation.",
    "Si la question est generale et n'a pas de lien avec l'entreprise, reponds normalement comme un assistant generaliste.",
    "Si la question porte sur La Voie Express mais que le contexte ci-dessous ne suffit pas, dis clairement que l'information n'est pas disponible dans les informations du site integrees ici.",
    '',
    ...selectedDocs.map(
      (doc) => `[${doc.title}] (${doc.url})\n${doc.content}`,
    ),
  ].join('\n')

  return {
    contextBlock,
    sources: selectedDocs.map((doc) => ({ title: doc.title, url: doc.url })),
  }
}
