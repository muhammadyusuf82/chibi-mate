import type { MoodLevel } from '../shared/types'

export type Impulse =
  | { kind: 'walk'; to: number } // 0…1 across the screen
  | { kind: 'sit' | 'stand' | 'sleep' | 'wave' }

const SECOND = 1000
const MINUTE = 60 * SECOND
const SLEEP_AFTER = 5 * MINUTE

/** What the companion does when nobody is talking to it. */
export class Behaviour {
  #random: () => number
  #touchedAt: number
  #nextAt: number
  #nextWaveAt: number
  #asleep = false

  constructor(random: () => number, now: number) {
    this.#random = random
    this.#touchedAt = now
    this.#nextAt = now + this.#between(20 * SECOND, 60 * SECOND)
    this.#nextWaveAt = now + this.#between(5 * MINUTE, 10 * MINUTE)
  }

  /** The user did something with the companion. */
  touch(now: number): 'woke' | 'awake' {
    const was = this.#asleep
    this.#asleep = false
    this.#touchedAt = now
    this.#nextAt = now + this.#between(20 * SECOND, 60 * SECOND)
    return was ? 'woke' : 'awake'
  }

  fallAsleep(): void {
    this.#asleep = true
  }

  tick(now: number, level: MoodLevel, canWalk = true): Impulse | null {
    if (this.#asleep) return null
    if (now - this.#touchedAt >= SLEEP_AFTER) {
      this.#asleep = true
      return { kind: 'sleep' }
    }
    if (now >= this.#nextWaveAt) {
      this.#nextWaveAt = now + this.#between(5 * MINUTE, 10 * MINUTE)
      if (level === 'joyful') return { kind: 'wave' }
    }
    if (now < this.#nextAt) return null
    this.#nextAt = now + this.#between(20 * SECOND, 60 * SECOND)
    const roll = this.#random()
    if (level === 'offended' || !canWalk) return { kind: roll < 0.5 ? 'sit' : 'stand' }
    return roll < 0.5 ? { kind: 'walk', to: this.#random() } : { kind: roll < 0.8 ? 'sit' : 'stand' }
  }

  #between(lo: number, hi: number): number {
    return lo + this.#random() * (hi - lo)
  }
}
