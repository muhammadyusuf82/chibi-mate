import { cheapestOf, modelName, modelsOf, PROVIDER_NAMES, providerOf, PROVIDERS, type ModelId, type Provider } from '../shared/models'
import type { Name, Persona } from '../shared/characters'
import type { CharacterCue, Lang, MoodLevel, Turn } from '../shared/types'
import { isCacheable, type AnswerCache } from './answerCache'
import { formatDuration } from './duration'
import { isWhim, matchIntent, type Intent } from './intents'
import { hear, moodLevel, pet, refuses, tire, type MoodState } from './mood'
import { isOnlyCall, isOnlySocial, readPoliteness } from './politeness'
import { reply, type ReplyKey } from './replies'
import { detectLang, tokenize } from './text'

export type AiFailure =
  | 'no-key' | 'bad-key' | 'no-credit' | 'rate-limit' | 'quota' | 'no-model' | 'region'
  | 'offline' | 'refused' | 'daily-limit' | 'failed'
export type AiResult = { ok: true; text: string } | { ok: false; reason: AiFailure }

export interface AiPort {
  ask(
    r: { text: string; lang: Lang; mood: MoodLevel; name: Name; about: string; history: Turn[] },
    onText: (delta: string) => void,
    signal: AbortSignal
  ): Promise<AiResult>
}

export interface ActionPort {
  startTimer(ms: number): void
  cancelTimers(): number
  openApp(name: string): Promise<'opened' | 'not-found'>
  getModel(): ModelId
  setModel(m: ModelId): void
  hasKey(p: Provider): boolean
  /** Who is on the screen. */
  getPersona(): Pick<Persona, 'name' | 'about' | 'temper'>
}

export type BrainEvent =
  | { type: 'cue'; cue: CharacterCue }
  | { type: 'text'; delta: string }
  | { type: 'done'; text: string; lang: Lang; source: 'local' | 'cache' | 'ai'; /** which ready-made answer it is */ key?: ReplyKey }

export interface BrainDeps {
  ai: AiPort
  actions: ActionPort
  cache: AnswerCache
  mood: MoodState
  now: () => number
  random: () => number
  emit: (e: BrainEvent) => void
}

const HISTORY_TTL = 5 * 60_000
const HISTORY_TURNS = 12

type Turnaround = { lang: Lang; level: MoodLevel; polite: boolean; current: () => boolean }

/** Decides who answers: a built-in command, the cache, or the chosen AI. */
export class Brain {
  #d: BrainDeps
  #mood: MoodState
  #history: Turn[] = []
  #historyAt = 0
  /** Whose words are in the history. */
  #historyOf = ''
  #running: AbortController | null = null

  constructor(d: BrainDeps) {
    this.#d = d
    this.#mood = d.mood
  }

  get mood(): MoodState { return this.#mood }

  pet(): void {
    const level = moodLevel(this.#mood, this.#d.now())
    if (level === 'offended') return this.#cue('refuse')
    this.#mood = pet(this.#mood, this.#d.now())
    this.#cue('happy')
  }

  /** Drops the answer in progress, if any. */
  interrupt(): void {
    this.#running?.abort()
    this.#running = null
  }

  async hear(text: string): Promise<void> {
    if (tokenize(text).length === 0) return
    this.interrupt()
    const run = this.#running = new AbortController()

    const { name, temper } = this.#d.actions.getPersona()
    const called = [...new Set([name.ru, name.en].map(n => tokenize(n).join(' ')))].filter(Boolean)
    if (isOnlyCall(text, called)) {
      return this.#say('listening', { lang: detectLang(text), level: moodLevel(this.#mood, this.#d.now()), polite: false, current: () => true })
    }

    const signals = readPoliteness(text)
    const rude = signals.has('insult') || signals.has('swear')
    this.#mood = hear(this.#mood, signals, this.#d.now(), temper)
    const t: Turnaround = {
      lang: detectLang(text),
      level: moodLevel(this.#mood, this.#d.now()),
      polite: signals.has('please'),
      current: () => !run.signal.aborted
    }

    if (rude) this.#cue('hurt')
    if (isOnlySocial(text, called) && rude) return this.#say(signals.has('insult') ? 'insulted' : 'swearing', t)
    const intent = matchIntent(text, called)
    if (intent) return this.#act(intent, t)
    if (isOnlySocial(text, called)) return this.#say('listening', t)
    return this.#think(text, t, run.signal)
  }

  async #act(i: Intent, t: Turnaround): Promise<void> {
    const { actions, now, random } = this.#d
    if (isWhim(i) && refuses(t.level, t.polite, random)) {
      this.#cue('refuse')
      return this.#say(t.level === 'offended' ? 'refuseOffended' : 'refuse', t)
    }
    const locale = t.lang === 'ru' ? 'ru-RU' : 'en-US'
    switch (i.kind) {
      case 'time':
        return this.#say('time', t, { time: new Date(now()).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false }) })
      case 'date':
        return this.#say('date', t, { date: new Date(now()).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }) })
      case 'timer':
        actions.startTimer(i.ms)
        return this.#say('timer', t, { duration: formatDuration(i.ms, t.lang) })
      case 'cancelTimer':
        return this.#say(actions.cancelTimers() > 0 ? 'timerCancelled' : 'noTimers', t)
      case 'openApp': {
        const result = await actions.openApp(i.name)
        if (t.current()) this.#say(result === 'opened' ? 'opened' : 'appNotFound', t, { name: i.name })
        return
      }
      case 'switchModel':
        if (!i.model) return this.#say('modelOptions', t, options(actions.getModel()))
        return this.#switchTo(i.model, t)
      case 'switchProvider': {
        const model = actions.getModel()
        return this.#switchTo(providerOf(model) === i.provider ? model : cheapestOf(i.provider), t)
      }
      case 'name':
        return this.#say('name', t, { name: actions.getPersona().name[t.lang] })
      case 'whichModel':
        return this.#say('whichModel', t, { model: modelName(actions.getModel()) })
      case 'dance':
        this.#mood = tire(this.#mood, now())
        this.#cue('dance')
        return this.#say('dance', t)
      case 'sleep':
        this.#say('sleep', t)
        return this.#cue('sleep')
      case 'greet': case 'bye': case 'wake':
        this.#cue('wave')
        return this.#say(i.kind, t)
      case 'thanks': case 'praise':
        this.#cue('happy')
        return this.#say(i.kind, t)
      default:
        return this.#say(i.kind, t)
    }
  }

  #switchTo(model: ModelId, t: Turnaround): void {
    const { actions } = this.#d
    const provider = providerOf(model)
    actions.setModel(model)
    this.#say(actions.hasKey(provider) ? 'modelSwitched' : 'modelNeedsKey', t, { model: modelName(model), provider: PROVIDER_NAMES[provider] })
  }

  async #think(text: string, t: Turnaround, signal: AbortSignal): Promise<void> {
    const { ai, actions, cache, now } = this.#d
    const model = actions.getModel()
    const { name, about } = actions.getPersona()
    const nature = about ? `${name.en}|${hash(about)}` : name.en
    // somebody else, or somebody changed: old answers would set the wrong tone
    if (now() - this.#historyAt > HISTORY_TTL || nature !== this.#historyOf) this.#history = []
    this.#historyOf = nature
    const scope = `${model}|${nature}`

    const known = cache.get(text, now(), scope)
    if (known !== null) {
      this.#remember(text, known)
      return this.#d.emit({ type: 'done', text: known, lang: detectLang(known), source: 'cache' })
    }

    this.#cue('think')
    let talking = false
    const result = await ai.ask({ text, lang: t.lang, mood: t.level, name, about, history: this.#history }, delta => {
      if (!t.current()) return
      if (!talking) { talking = true; this.#cue('talk') }
      this.#d.emit({ type: 'text', delta })
    }, signal)
    if (!t.current()) return

    if (!result.ok) return this.#say(result.reason, t, { provider: PROVIDER_NAMES[providerOf(model)], model: modelName(model) })
    const answer = result.text.trim()
    if (!answer) return this.#say('failed', t, { provider: PROVIDER_NAMES[providerOf(model)] })
    const good = t.level !== 'grumpy' && t.level !== 'offended'
    if (this.#history.length === 0 && good && isCacheable(text)) cache.put(text, answer, now(), scope)
    this.#remember(text, answer)
    this.#d.emit({ type: 'done', text: answer, lang: detectLang(answer), source: 'ai' })
  }

  #remember(q: string, a: string): void {
    this.#history = [...this.#history, { role: 'user', text: q } as const, { role: 'assistant', text: a } as const].slice(-HISTORY_TURNS)
    this.#historyAt = this.#d.now()
  }

  #cue(cue: CharacterCue): void {
    this.#d.emit({ type: 'cue', cue })
  }

  #say(key: ReplyKey, t: Turnaround, vars: Record<string, string> = {}): void {
    this.#d.emit({ type: 'done', text: reply(key, t.lang, t.level, this.#d.random, vars), lang: t.lang, source: 'local', key })
  }
}

/** A short fingerprint; answers given in one manner must not be repeated in another. */
function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

/** What there is to choose from: the models at hand, then the other AIs. */
function options(current: ModelId): Record<string, string> {
  const mine = providerOf(current)
  return {
    model: modelName(current),
    models: modelsOf(mine).map(m => m.name).join(', '),
    others: PROVIDERS.filter(p => p !== mine).map(p => PROVIDER_NAMES[p]).join(', ')
  }
}
