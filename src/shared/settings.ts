import type { ModelId, Provider } from './models'

export interface Settings {
  model: ModelId
  quiet: boolean
  dailyTokenLimit: number
  micDeviceId: string | null
}

export type SpeechState =
  | { phase: 'download' | 'unpack'; done: number; total: number }
  | { phase: 'ready' }
  | { phase: 'failed' }

export type SettingsView = Settings & { keys: Record<Provider, boolean>; tokensToday: number; speech: SpeechState }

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
