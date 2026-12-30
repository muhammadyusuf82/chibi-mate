import type { ModelId, Provider } from './models'

export const LOOKS = ['2d', '3d'] as const
export type Look = (typeof LOOKS)[number]

/** The flat characters; each has its own folder in resources/stickers. */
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
  character: Character
}

export type SpeechState =
  | { phase: 'download' | 'unpack'; done: number; total: number }
  | { phase: 'ready' }
  | { phase: 'failed' }

export type SettingsView = Settings & { keys: Record<Provider, boolean>; tokensToday: number; characters: Character[]; speech: SpeechState; voice: SpeechState }

/** What the settings page may do; implemented by the preload script. A key goes in and never comes out. */
export interface SettingsBridge {
  get(): Promise<SettingsView>
  set(change: Partial<Settings>): Promise<void>
  saveKey(provider: Provider, key: string): Promise<'saved' | 'invalid' | 'unavailable'>
  clearKey(provider: Provider): Promise<void>
  retrySpeech(): void
  openConsole(provider: Provider): void
  onChange(cb: () => void): () => void
}
declare global {
  interface Window { settings: SettingsBridge }
}
