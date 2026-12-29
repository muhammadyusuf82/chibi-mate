import { detectLang } from '../../core/text'
import type { Lang } from '../../shared/types'
import { takeSentences } from './sentences'

const PREFERRED = /irina|zira|svetlana|aria|jenny/i

/** Reads answers aloud with the voices of Windows, sentence by sentence while they are still arriving. */
export class Voice {
  #onTalking: (on: boolean) => void
  #buffer = ''
  /** Kept here because Chromium forgets utterances nobody refers to, together with their events. */
  #pending = new Set<SpeechSynthesisUtterance>()

  constructor(onTalking: (on: boolean) => void) {
    this.#onTalking = onTalking
    speechSynthesis.getVoices() // the list loads in the background
  }

  get talking(): boolean { return this.#pending.size > 0 }

  /** The next piece of an answer that is still being written. */
  feed(delta: string): void {
    const { sentences, rest } = takeSentences(this.#buffer + delta)
    this.#buffer = rest
    for (const s of sentences) this.speak(s, detectLang(s))
  }

  /** The answer is complete: say what is left of it. */
  finish(): void {
    const rest = this.#buffer.trim()
    this.#buffer = ''
    if (rest) this.speak(rest, detectLang(rest))
  }

  speak(text: string, lang: Lang): void {
    const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(lang))
    const voice = voices.find(v => PREFERRED.test(v.name)) ?? voices[0]
    if (!voice) return
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.pitch = 1.5
    u.rate = 1.1
    u.onstart = () => { if (this.#pending.has(u)) this.#onTalking(true) }
    u.onend = u.onerror = () => {
      if (this.#pending.delete(u) && !this.talking) this.#onTalking(false)
    }
    this.#pending.add(u)
    speechSynthesis.speak(u)
  }

  /** Forgets the sentence that is still arriving. */
  drop(): void { this.#buffer = '' }

  stop(): void {
    this.#buffer = ''
    this.#pending.clear()
    speechSynthesis.cancel()
    this.#onTalking(false)
  }
}
