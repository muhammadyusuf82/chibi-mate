import { detectLang } from '../../core/text'
import type { Clip } from '../../shared/bridge'
import type { Lang } from '../../shared/types'
import { playClip } from './player'
import { takeSentences } from './sentences'

const PREFERRED = /irina|zira|svetlana|aria|jenny/i
/** The sentence being said and the one after it; more would be wasted when the user interrupts. */
const AHEAD = 2

interface Phrase { text: string; lang: Lang; laugh: boolean; clip?: Promise<Clip | null> }
type Render = (text: string, lang: Lang, laugh: boolean) => Promise<Clip | null>
/** Plays the sound and returns the way to stop it. */
type Play = (clip: Clip, onEnd: () => void) => () => void

/** Reads answers aloud sentence by sentence while they are still arriving: with the character's own voice, else with that of Windows. */
export class Voice {
  #onTalking: (on: boolean) => void
  #render: Render
  #play: Play
  #buffer = ''
  #queue: Phrase[] = []
  #current: Phrase | null = null
  #silence: () => void = () => {}
  /** Kept here because Chromium forgets utterances nobody refers to, together with their events. */
  #utterance: SpeechSynthesisUtterance | null = null

  constructor(onTalking: (on: boolean) => void, render: Render = (...a) => window.mate.voice(...a), play: Play = playClip) {
    this.#onTalking = onTalking
    this.#render = render
    this.#play = play
    speechSynthesis.getVoices() // the list loads in the background
  }

  get talking(): boolean { return this.#queue.length > 0 }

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

  speak(text: string, lang: Lang, laugh = false): void {
    this.#queue.push({ text, lang, laugh })
    this.#prepare()
    if (!this.#current) void this.#next()
  }

  /** Forgets the sentence that is still arriving. */
  drop(): void { this.#buffer = '' }

  stop(): void {
    this.#buffer = ''
    this.#queue = []
    this.#current = null
    this.#silence()
    this.#silence = () => {}
    this.#onTalking(false)
  }

  #prepare(): void {
    for (const p of this.#queue.slice(0, AHEAD)) p.clip ??= this.#render(p.text, p.lang, p.laugh).catch(() => null)
  }

  /** The first phrase of the queue stays there until it has been said. */
  async #next(): Promise<void> {
    const phrase = this.#current = this.#queue[0] ?? null
    if (!phrase) return this.#onTalking(false)
    this.#prepare()
    const clip = await phrase.clip!
    if (this.#current !== phrase) return // stopped meanwhile
    const end = () => {
      if (this.#current !== phrase) return
      this.#queue.shift()
      void this.#next()
    }
    if (clip) {
      this.#onTalking(true)
      this.#silence = this.#play(clip, end)
    } else this.#sayNatively(phrase, end)
  }

  #sayNatively({ text, lang }: Phrase, end: () => void): void {
    const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(lang))
    const voice = voices.find(v => PREFERRED.test(v.name)) ?? voices[0]
    if (!voice) return end()
    const u = this.#utterance = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.pitch = 1.5
    u.rate = 1.1
    u.onstart = () => { if (this.#utterance === u) this.#onTalking(true) }
    u.onend = u.onerror = end
    this.#silence = () => { this.#utterance = null; speechSynthesis.cancel() }
    speechSynthesis.speak(u)
  }
}
