import type { BrainEvent } from '../core/brain'
import type { CharacterCue, MoodLevel } from './types'

export type StatusEvent =
  | { type: 'body'; cue: CharacterCue; heading: -1 | 0 | 1 }
  | { type: 'mood'; level: MoodLevel }
  | { type: 'prefs'; quiet: boolean; micDeviceId: string | null }
export type CompanionEvent = BrainEvent | StatusEvent

export const GESTURES = ['click', 'dragStart', 'dragEnd', 'talkStart', 'talkEnd'] as const
export type GestureEvent = (typeof GESTURES)[number]
export const ZONES = ['head', 'body'] as const
export type Zone = (typeof ZONES)[number]

/** What the companion page may do; implemented by the preload script. */
export interface MateBridge {
  test: boolean
  ready(): void
  onEvent(cb: (e: CompanionEvent) => void): () => void
  setHit(over: boolean): void
  gesture(e: GestureEvent, zone: Zone): void
  /** 16 kHz mono samples; null when there is no microphone. */
  speech(pcm: Float32Array | null): void
  openMenu(): void
  /** Test mode only: text instead of speech. */
  say?(text: string): void
}
declare global {
  interface Window { mate: MateBridge }
}
