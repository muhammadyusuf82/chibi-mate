import type { Clip } from './bridge'
import type { Card, CharacterId, Draft, OwnId, Profile, Who } from './characters'
import type { ModelId, Provider } from './models'
import type { MoodLevel } from './types'

export const LOOKS = ['2d', '3d'] as const
export type Look = (typeof LOOKS)[number]

/** The 3D figures: the robot is drawn by the program, the others are files in resources/character. */
export const FIGURES = ['robot', 'boy', 'girl'] as const
export type FigureId = (typeof FIGURES)[number]

/** What the character may do with the computer. The user decides; nothing outside this list exists. */
export const PERMISSIONS = ['programs', 'sites', 'media', 'system', 'internet'] as const
export type Permission = (typeof PERMISSIONS)[number]
export type Allow = Record<Permission, boolean>

/** The flat characters of the program; each has its own folder in resources/stickers. */
export const CHARACTERS = ['hat', 'horns', 'green'] as const
export type Character = (typeof CHARACTERS)[number]

export interface Settings {
  model: ModelId
  quiet: boolean
  dailyTokenLimit: number
  micDeviceId: string | null
  /** Stickers or the 3D figure. */
  look: Look
  /** Whose stickers the 2D look shows. */
  character: CharacterId
  /** Whom the 3D look shows. */
  figure: FigureId
  allow: Allow
  /** The robot has been put on the screen once after the update; from then on the user's choice stands. */
  metRobot: boolean
}

export type SpeechState =
  | { phase: 'download' | 'unpack'; done: number; total: number }
  | { phase: 'ready' }
  | { phase: 'failed' }

export type SettingsView = Settings & { keys: Record<Provider, boolean>; tokensToday: number; who: Who; cast: Card[]; mood: MoodLevel; speech: SpeechState; voice: SpeechState }

/** What the settings page may do; implemented by the preload script. A key goes in and never comes out. */
export interface SettingsBridge {
  get(): Promise<SettingsView>
  set(change: Partial<Settings>): Promise<void>
  saveKey(provider: Provider, key: string): Promise<'saved' | 'invalid' | 'unavailable'>
  clearKey(provider: Provider): Promise<void>
  retrySpeech(): void
  openConsole(provider: Provider): void
  setProfile(who: Who, change: Partial<Profile>): Promise<void>
  /** null makes a new character. The answer is who it became; it appears on the screen at once. */
  saveCharacter(id: OwnId | null, draft: Draft): Promise<OwnId>
  removeCharacter(id: OwnId): Promise<void>
  /** A few words in this voice; null while the voices are not downloaded. */
  tryVoice(voice: number): Promise<Clip | null>
  onChange(cb: () => void): () => void
}
declare global {
  interface Window { settings: SettingsBridge }
}
