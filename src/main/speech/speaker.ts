import { spoken } from '../../core/spoken'
import type { Clip } from '../../shared/bridge'
import { infoOf } from '../../shared/characters'
import type { Character } from '../../shared/settings'
import type { Lang, MoodLevel } from '../../shared/types'
import type { ModelService } from './service'

export interface VoiceOrder { text: string; lang: Lang; sid: number; speed: number }

/** How the mood changes the voice; 1.05 is the natural tempo of the model. */
const MANNER: Record<MoodLevel, { tempo: number; pitch: number }> = {
  joyful: { tempo: 1.14, pitch: 1.06 },
  friendly: { tempo: 1.09, pitch: 1.03 },
  neutral: { tempo: 1.05, pitch: 1 },
  grumpy: { tempo: 0.99, pitch: 0.97 },
  offended: { tempo: 0.93, pitch: 0.95 }
}
const TIMEOUT_MS = 20_000
const REMEMBERED = 100
const SHORT_S = 8

export interface Manner { who: Character | null; mood: MoodLevel; laugh?: boolean }

/** Gives every character its own voice. null means "let Windows speak": no model yet, or something went wrong. */
export class Speaker {
  #model: Pick<ModelService<VoiceOrder, Clip>, 'state' | 'process'>
  /** Short phrases come back all the time and should sound at once. */
  #known = new Map<string, Clip>()

  constructor(model: Pick<ModelService<VoiceOrder, Clip>, 'state' | 'process'>) {
    this.#model = model
  }

  async say(text: string, lang: Lang, { who, mood, laugh }: Manner): Promise<Clip | null> {
    if (this.#model.state.phase !== 'ready' || !/[\p{L}\p{N}]/u.test(text)) return null
    const { tempo, pitch } = MANNER[mood]
    // played back faster, the sound gets higher; the model makes up for the tempo
    const order: VoiceOrder = { text: spoken(text, lang) + (laugh ? ' <laugh>' : ''), lang, sid: infoOf(who).voice, speed: tempo / pitch }
    const key = JSON.stringify(order)
    const known = this.#known.get(key)
    if (known) return known
    try {
      const { pcm, rate } = await this.#inTime(this.#model.process.ask(order))
      const clip = { pcm, rate: Math.round(rate * pitch) }
      if (pcm.length < SHORT_S * rate) this.#remember(key, clip)
      return clip
    } catch (e) {
      console.error('Voice:', e)
      return null
    }
  }

  #remember(key: string, clip: Clip): void {
    this.#known.set(key, clip)
    if (this.#known.size > REMEMBERED) this.#known.delete(this.#known.keys().next().value!)
  }

  async #inTime<T>(work: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined
    try {
      return await Promise.race([work, new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('The voice takes too long')), TIMEOUT_MS)
      })])
    } finally {
      clearTimeout(timer)
    }
  }
}
