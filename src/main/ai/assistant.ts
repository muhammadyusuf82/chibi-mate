import type { AiFailure, AiPort, AiResult } from '../../core/brain'
import type { ToolSpec } from '../../core/tools'
import { providerOf, type ModelId, type Provider } from '../../shared/models'
import type { Settings } from '../store'
import { claude } from './claude'
import { gemini } from './gemini'
import { openAi } from './openai'
import { Speakable } from './speakable'
import type { UsageMeter } from './usage'

export type Ask = Parameters<AiPort['ask']>[0]
/** What the AI may use for this answer. */
export interface Offer { specs: ToolSpec[]; web: boolean }
export interface Call {
  model: ModelId
  apiKey: string
  fetch: typeof fetch
  signal: AbortSignal
  retryDelay: number
  /** Tokens as far as they are known; filled in along the way, so that an interrupted answer is counted too. */
  spent: { input: number; output: number }
  onText: (delta: string) => void
  /** What follows is a separate remark. */
  onPause: () => void
}
export interface ToolCall { id: string; name: string; args: unknown }
/** One request and its answer. `more`: the service wants to go on although it has asked for nothing. */
export type Round = { ok: true; calls: ToolCall[]; searched?: boolean; more?: boolean } | { ok: false; reason: AiFailure }
/** One question to one service, with everything that has been said back and forth about it. */
export interface Dialogue {
  round(c: Call): Promise<Round>
  give(results: { call: ToolCall; text: string }[]): void
}
export type OpenDialogue = (r: Ask, model: ModelId, offer: Offer) => Dialogue

const SERVICES: Record<Provider, OpenDialogue> = { claude, openai: openAi, gemini }
/** Enough for "find it, play it, tell me", and an end to going round in circles. */
const MAX_ROUNDS = 5
/** Reasons that may lie in the tools: not switched on for this account, free searches used up, not for this model. */
const MAY_BE_TOOLS: readonly AiFailure[] = ['failed', 'quota', 'no-model']
/** Google refuses the search to a free key with the same code as too many questions. */
const MAY_BE_WEB: readonly AiFailure[] = [...MAY_BE_TOOLS, 'rate-limit']
/** How long a refused search is not asked for again: every try costs one of the few free requests. */
const WEB_REST = 6 * 3_600_000

export interface AssistantDeps {
  getKey: (p: Provider) => string | null
  getSettings: () => Settings
  usage: UsageMeter
  fetch?: typeof fetch
  retryDelay?: number
  now?: () => number
}

/** Asks whichever AI the user has chosen, with the user's own key and within the daily limit. */
export class Assistant implements AiPort {
  #d: AssistantDeps
  /** Model and key that were refused the search, and when. */
  #noWeb = new Map<string, number>()

  constructor(d: AssistantDeps) {
    this.#d = d
  }

  async ask(r: Ask, onText: (delta: string) => void, signal: AbortSignal): Promise<AiResult> {
    const { getKey, getSettings, usage, now = Date.now } = this.#d
    const { model, dailyTokenLimit } = getSettings()
    const apiKey = getKey(providerOf(model))
    if (!apiKey) return { ok: false, reason: 'no-key' }
    if (usage.today() >= dailyTokenLimit) return { ok: false, reason: 'daily-limit' }

    const { specs } = r.tools
    const who = `${model} ${apiKey}`
    const web = r.tools.web && now() - (this.#noWeb.get(who) ?? -Infinity) >= WEB_REST
    const offers: Offer[] = [{ specs, web }]
    if (web) offers.push({ specs, web: false })
    if (specs.length) offers.push({ specs: [], web: false })
    let result: AiResult = { ok: false, reason: 'failed' }
    for (const offer of offers) {
      const { began, ...rest } = await this.#converse(r, offer, { model, apiKey, signal }, onText)
      result = rest.result
      // it works as soon as the search is left out
      if (result.ok && web && !offer.web && offer.specs === specs) this.#noWeb.set(who, now())
      if (result.ok || began || signal.aborted || !(offer.web ? MAY_BE_WEB : MAY_BE_TOOLS).includes(result.reason)) break
    }
    return result
  }

  /** Question, tools, answer. `began`: something has been said or done, so it must not start anew. */
  async #converse(r: Ask, offer: Offer, to: Pick<Call, 'model' | 'apiKey' | 'signal'>, onText: (delta: string) => void): Promise<{ result: AiResult; began: boolean }> {
    const { usage, fetch = globalThis.fetch, retryDelay = 700 } = this.#d
    const dialogue = SERVICES[providerOf(to.model)](r, to.model, offer)
    const speech = new Speakable(onText)
    let began = false, searched = false
    const answer = () => { speech.end(); return { ok: true as const, text: speech.text, ...(searched && { fresh: true }) } }

    for (let n = 0; n < MAX_ROUNDS; n++) {
      const spent = { input: 0, output: 0 }
      let received = 0
      let round: Round
      try {
        round = await dialogue.round({
          ...to, fetch, retryDelay, spent,
          onText: delta => { received += delta.length; began ||= delta !== ''; speech.add(delta) },
          onPause: () => speech.pause()
        })
      } finally {
        // an interrupted answer never reports its output, yet it is paid for: about three characters a token
        const total = spent.input + Math.max(spent.output, Math.ceil(received / 3))
        if (total > 0) usage.add(total)
      }
      if (!round.ok) return { result: round, began }
      searched ||= !!round.searched
      if (round.calls.length === 0 && !round.more) return { result: answer(), began }

      const results = []
      for (const call of round.calls) {
        if (to.signal.aborted) return { result: { ok: false, reason: 'failed' }, began }
        began = true
        results.push({ call, text: await r.tools.use(call.name, call.args) })
      }
      if (results.length) dialogue.give(results)
      speech.pause()
    }
    return { result: answer(), began }
  }
}
