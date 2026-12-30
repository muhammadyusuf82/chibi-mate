import { CHARACTERS, type Character, type Settings } from './settings'

/** A character the user has made: its folder is called the same. */
export const OWN_ID = /^u-[0-9a-f]{8}$/
export type OwnId = `u-${string}`
export type CharacterId = Character | OwnId
/** Who can be on the screen; '3d' is the 3D figure. */
export type Who = CharacterId | '3d'

export const TEMPERS = ['calm', 'normal', 'touchy'] as const
/** How hard rudeness hits. */
export type Temper = (typeof TEMPERS)[number]

export const VOICES = 10
export const MAX_ABOUT = 1200
export const MAX_NAME = 30

/** What the user can change about any character. */
export interface Profile {
  /** The user's own words about its nature; empty means the usual one. */
  about: string
  temper: Temper
  /** Speaker number inside the voice model, counted from 0. */
  voice: number
}
export interface Name { ru: string; en: string }
export interface Persona extends Profile { name: Name }

const plain = { about: '', temper: 'normal' as const }
export const BUILT_IN: Record<Character | '3d', Persona> = {
  hat: { ...plain, name: { ru: 'Пом-Пом', en: 'Pom-Pom' }, voice: 1 },
  horns: { ...plain, name: { ru: 'Дань Хэн', en: 'Dan Heng' }, voice: 8 },
  green: { ...plain, name: { ru: 'Анакса', en: 'Anaxa' }, voice: 9 },
  '3d': { ...plain, name: { ru: 'Мейт', en: 'Mate' }, voice: 0 }
}

/** The occasions a picture can be chosen for. */
export const SLOTS = ['calm', 'happy', 'talk', 'think', 'ask', 'surprised', 'sad', 'angry', 'rest'] as const
export type Slot = (typeof SLOTS)[number]
export type Slots = Record<Slot, number[]>
export const MAX_PICTURES = 40

/** character.json of a character the user has made; its pictures are 0.webp, 1.webp and so on. */
export interface OwnSheet { name: string; count: number; slots: Slots; /** changes with every edit */ version: number }
/** What the editor hands over: square .webp files. */
export interface Draft { name: string; pictures: Uint8Array[]; slots: Slots }

/** One entry of the character list in the settings. */
export interface Card extends Profile { who: Who; name: string; picture: string | null; own: boolean }

/** Who is on the screen: the chosen flat character, another one if it is gone, or the 3D figure. */
export function whoIs({ look, character }: Pick<Settings, 'look' | 'character'>, present: readonly CharacterId[] = CHARACTERS): Who {
  if (look !== '2d') return '3d'
  return present.includes(character) ? character : present[0] ?? '3d'
}
export const choiceOf = (who: Who): Partial<Settings> => (who === '3d' ? { look: '3d' } : { look: '2d', character: who })
