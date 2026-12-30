import type { BrainEvent } from '../core/brain'
import type { CharacterCue, Lang, MoodLevel } from './types'

export type StatusEvent =
  | { type: 'body'; cue: CharacterCue; heading: -1 | 0 | 1 }
  | { type: 'mood'; level: MoodLevel }
  | { type: 'prefs'; quiet: boolean; micDeviceId: string | null }
  /** The press is known here: answers from now on belong to it. */
  | { type: 'listening' }
  /** Fall silent and forget the conversation; the companion was hidden. */
  | { type: 'stop' }
  /** Must be heard whatever else is going on. */
  | { type: 'announce'; text: string; lang: Lang }
export type CompanionEvent = BrainEvent | StatusEvent

export const GESTURES = ['click', 'dragStart', 'dragEnd', 'talkStart', 'talkEnd'] as const
export type GestureEvent = (typeof GESTURES)[number]
export const ZONES = ['head', 'body'] as const
export type Zone = (typeof ZONES)[number]

export const BUTTONS = ['settings', 'next', 'quiet'] as const
export type Button = (typeof BUTTONS)[number]

/** A piece of sound; played at `rate`, it is as high and fast as the mood wants. */
export interface Clip { pcm: Float32Array; rate: number }

/** What the companion page may do; implemented by the preload script. */
export interface MateBridge {
  test: boolean
  ready(): void
  onEvent(cb: (e: CompanionEvent) => void): () => void
  setHit(over: boolean): void
  /** `press` numbers the presses, so that a late recording is not taken for the current one. */
  gesture(e: GestureEvent, zone: Zone, press: number): void
  /** 16 kHz mono samples; null when there is no microphone. */
  speech(pcm: Float32Array | null, press: number): void
  /** The text in the character's own voice; null when that voice is not there and Windows has to speak. */
  voice(text: string, lang: Lang, laugh: boolean): Promise<Clip | null>
  openMenu(): void
  /** The little buttons beside the character. */
  press(button: Button): void
  /** The graphics are lost for good: start the page anew. */
  reload(): void
  /** Test mode only: text instead of speech. */
  say?(text: string): void
}
declare global {
  interface Window { mate: MateBridge }
}
