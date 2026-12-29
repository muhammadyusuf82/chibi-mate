export type Lang = 'ru' | 'en'
export type MoodLevel = 'joyful' | 'friendly' | 'neutral' | 'grumpy' | 'offended'
export type Turn = { role: 'user' | 'assistant'; text: string }

export const CUES = [
  'idle', 'walk', 'sit', 'sleep', 'listen', 'think', 'talk',
  'dance', 'wave', 'refuse', 'hurt', 'happy', 'held', 'fall'
] as const
export type CharacterCue = (typeof CUES)[number]
