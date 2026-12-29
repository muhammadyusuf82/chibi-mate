export const PROVIDERS = ['claude', 'openai', 'gemini'] as const
export type Provider = (typeof PROVIDERS)[number]
/** As people call them, not as the companies are named. */
export const PROVIDER_NAMES: Record<Provider, string> = { claude: 'Claude', openai: 'GPT', gemini: 'Gemini' }

/** The cheapest model of each provider comes first: it is the one a provider starts with. */
export const MODELS = [
  { id: 'claude-haiku-5-5', provider: 'claude', name: 'Haiku 5.5' },
  { id: 'claude-sonnet-5-6', provider: 'claude', name: 'Sonnet 5.6' },
  { id: 'claude-opus-5-6', provider: 'claude', name: 'Opus 5.6' },
  { id: 'gpt-6-luna', provider: 'openai', name: 'GPT-6 Luna' },
  { id: 'gpt-6.2-sol', provider: 'openai', name: 'GPT-6.2 Sol' },
  { id: 'gpt-6.3-astra', provider: 'openai', name: 'GPT-6.3 Astra' },
  { id: 'gemini-3.5-flash-lite', provider: 'gemini', name: 'Gemini Flash-Lite' },
  { id: 'gemini-helium', provider: 'gemini', name: 'Gemini Helium' },
  { id: 'gemini-4-carbon', provider: 'gemini', name: 'Gemini Carbon' }
] as const satisfies readonly { id: string; provider: Provider; name: string }[]

export type Model = (typeof MODELS)[number]
export type ModelId = Model['id']
export const MODEL_IDS = MODELS.map(m => m.id) as [ModelId, ...ModelId[]]

const byId = (id: ModelId): Model => MODELS.find(m => m.id === id)!
export const modelName = (id: ModelId): string => byId(id).name
export const providerOf = (id: ModelId): Provider => byId(id).provider
export const modelsOf = (p: Provider): Model[] => MODELS.filter(m => m.provider === p)
export const cheapestOf = (p: Provider): ModelId => modelsOf(p)[0]!.id

/** A key for one provider is of no use while a model of another, keyless one is chosen. */
export const modelAfterKey = (current: ModelId, saved: Provider, currentHasKey: boolean): ModelId =>
  currentHasKey || providerOf(current) === saved ? current : cheapestOf(saved)
