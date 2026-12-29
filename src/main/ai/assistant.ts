import type { AiPort, AiResult } from '../../core/brain'
import { providerOf, type ModelId, type Provider } from '../../shared/models'
import type { Settings } from '../store'
import { askClaude } from './claude'
import { askGemini } from './gemini'
import { askOpenAi } from './openai'
import type { UsageMeter } from './usage'

export type Ask = Parameters<AiPort['ask']>[0]
export interface Call {
  model: ModelId
  apiKey: string
  fetch: typeof fetch
  signal: AbortSignal
  retryDelay: number
  /** Tokens as far as they are known; filled in along the way, so that an interrupted answer is counted too. */
  spent: { input: number; output: number }
  onText: (delta: string) => void
}
export type AskProvider = (r: Ask, c: Call) => Promise<AiResult>

const ASK: Record<Provider, AskProvider> = { claude: askClaude, openai: askOpenAi, gemini: askGemini }

export interface AssistantDeps {
  getKey: (p: Provider) => string | null
  getSettings: () => Settings
  usage: UsageMeter
  fetch?: typeof fetch
  retryDelay?: number
}

/** Asks whichever AI the user has chosen, with the user's own key and within the daily limit. */
export class Assistant implements AiPort {
  #d: AssistantDeps

  constructor(d: AssistantDeps) {
    this.#d = d
  }

  async ask(r: Ask, onText: (delta: string) => void, signal: AbortSignal): Promise<AiResult> {
    const { getKey, getSettings, usage, fetch = globalThis.fetch, retryDelay = 700 } = this.#d
    const { model, dailyTokenLimit } = getSettings()
    const provider = providerOf(model)
    const apiKey = getKey(provider)
    if (!apiKey) return { ok: false, reason: 'no-key' }
    if (usage.today() >= dailyTokenLimit) return { ok: false, reason: 'daily-limit' }

    const spent = { input: 0, output: 0 }
    let received = 0
    try {
      return await ASK[provider](r, {
        model, apiKey, fetch, signal, retryDelay, spent,
        onText: delta => { received += delta.length; onText(delta) }
      })
    } finally {
      // an interrupted answer never reports its output, yet it is paid for: about three characters a token
      const total = spent.input + Math.max(spent.output, Math.ceil(received / 3))
      if (total > 0) usage.add(total)
    }
  }
}
