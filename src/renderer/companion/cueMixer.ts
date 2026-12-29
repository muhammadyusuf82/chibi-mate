import type { ReplyKey } from '../../core/replies'
import type { CharacterCue } from '../../shared/types'

/** How long a gesture lasts. Those not listed last until something replaces them. */
const DURATION: Partial<Record<CharacterCue, number>> = { wave: 2600, happy: 2600, hurt: 3200, refuse: 3200, dance: 8000 }

/** Picks one pose out of what the body does, what the brain asks for and whether the voice is speaking. */
export class CueMixer {
  #base: CharacterCue = 'idle'
  #gesture: { cue: CharacterCue; until: number } | null = null
  #talking = false
  /** The ready-made answer in the bubble, if any. */
  reply: ReplyKey | null = null

  setBase(cue: CharacterCue): void { this.#base = cue }
  setTalking(on: boolean): void {
    this.#talking = on
    this.settle()
  }
  /** Listening, thinking and talking are over; a gesture with its own length plays on. */
  settle(): void {
    if (this.#gesture?.until === Infinity) this.#gesture = null
  }
  play(cue: CharacterCue, now: number): void {
    this.#gesture = { cue, until: now + (DURATION[cue] ?? Infinity) }
  }
  react(key: ReplyKey | null): void { this.reply = key }
  stop(): void { this.#gesture = null }

  current(now: number): CharacterCue {
    if (this.#base === 'held' || this.#base === 'fall') return this.#base
    if (this.#gesture && now < this.#gesture.until) return this.#gesture.cue
    return this.#talking ? 'talk' : this.#base
  }
}
