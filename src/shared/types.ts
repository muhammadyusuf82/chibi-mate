export type Lang = 'ru' | 'en'
export type MoodLevel = 'joyful' | 'friendly' | 'neutral' | 'grumpy' | 'offended'
export type Turn = { role: 'user' | 'assistant'; text: string }

export const MODEL_IDS = ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'] as const
export type ModelId = (typeof MODEL_IDS)[number]

export const CUES = [
  'idle', 'walk', 'sit', 'sleep', 'listen', 'think', 'talk',
  'dance', 'wave', 'refuse', 'hurt', 'happy', 'held', 'fall'
] as const
export type CharacterCue = (typeof CUES)[number]
