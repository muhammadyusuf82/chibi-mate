import type { MoodLevel } from '../shared/types'
import type { Temper } from '../shared/characters'
import type { PolitenessSignal } from './politeness'

export interface MoodState {
  politeness: number
  updatedAt: number
  lastThanksAt: number | null
  lastPraiseAt: number | null
  lastPetAt: number | null
  fatigue: number
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const RECOVERY_PER_HOUR = 4
const REPEAT_WINDOW = MINUTE
const PET_WINDOW = 10 * MINUTE
const MAX_LOSS = 20
const MAX_FATIGUE = 10
/** Rudeness counts more for a touchy character and less for a calm one. */
const SENSITIVITY: Record<Temper, number> = { calm: 0.5, normal: 1, touchy: 1.5 }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const initialMood = (now: number): MoodState =>
  ({ politeness: 10, updatedAt: now, lastThanksAt: null, lastPraiseAt: null, lastPetAt: null, fatigue: 0 })

/** Grudges and gratitude fade towards zero; a clock that moved back changes nothing. */
function settle(s: MoodState, now: number): MoodState {
  const elapsed = Math.max(0, now - s.updatedAt)
  const step = (elapsed / HOUR) * RECOVERY_PER_HOUR
  return {
    ...s,
    politeness: Math.sign(s.politeness) * Math.max(0, Math.abs(s.politeness) - step),
    fatigue: Math.max(0, s.fatigue - elapsed / MINUTE),
    updatedAt: now
  }
}

const isRepeat = (last: number | null, now: number) => last !== null && Math.abs(now - last) < REPEAT_WINDOW

export function hear(prev: MoodState, signals: Set<PolitenessSignal>, now: number, temper: Temper = 'normal'): MoodState {
  const s = settle(prev, now)
  if (signals.size === 0) return { ...s, politeness: s.politeness > 0 ? Math.max(0, s.politeness - 1) : s.politeness }

  let gain = 0
  if (signals.has('please')) gain += 4
  if (signals.has('thanks') && !isRepeat(s.lastThanksAt, now)) { gain += 6; s.lastThanksAt = now }
  if (signals.has('praise') && !isRepeat(s.lastPraiseAt, now)) { gain += 8; s.lastPraiseAt = now }
  if (signals.has('apology')) gain += s.politeness < 0 ? 10 : 2
  if (signals.has('swear')) gain -= 8
  if (signals.has('insult')) gain -= 20
  return { ...s, politeness: clamp(s.politeness + (gain < 0 ? Math.max(-MAX_LOSS, gain) * SENSITIVITY[temper] : gain), -100, 100) }
}

export const pet = (s: MoodState, now: number): MoodState => ({ ...settle(s, now), lastPetAt: now })

export function tire(prev: MoodState, now: number): MoodState {
  const s = settle(prev, now)
  return { ...s, fatigue: Math.min(MAX_FATIGUE, s.fatigue + 2) }
}

/** Politeness plus a small correction (-15…+10), so manners always outweigh the rest. */
export function moodScore(state: MoodState, now: number): number {
  const s = settle(state, now)
  const night = new Date(now).getHours() < 6 ? -5 : 0
  const petted = s.lastPetAt !== null && Math.abs(now - s.lastPetAt) < PET_WINDOW ? 10 : 0
  return s.politeness + night - s.fatigue + petted || 0
}

export function moodLevel(s: MoodState, now: number): MoodLevel {
  const m = moodScore(s, now)
  return m >= 50 ? 'joyful' : m >= 15 ? 'friendly' : m >= -15 ? 'neutral' : m >= -50 ? 'grumpy' : 'offended'
}

/** Only ever asked about whims; useful requests are never refused. */
export function refuses(level: MoodLevel, polite: boolean, random: () => number): boolean {
  if (level === 'offended') return true
  return level === 'grumpy' && !polite && random() < 0.4
}
