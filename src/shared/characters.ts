import { CHARACTERS, type Character, type Settings } from './settings'

export interface CharacterInfo {
  name: { ru: string; en: string }
  /** Speaker number inside the voice model, counted from 0. */
  voice: number
}
export const CHARACTER_INFO: Record<Character, CharacterInfo> = {
  hat: { name: { ru: 'Пом-Пом', en: 'Pom-Pom' }, voice: 1 },
  horns: { name: { ru: 'Дань Хэн', en: 'Dan Heng' }, voice: 8 },
  green: { name: { ru: 'Анакса', en: 'Anaxa' }, voice: 9 }
}
/** The 3D figure. */
export const MATE: CharacterInfo = { name: { ru: 'Мейт', en: 'Mate' }, voice: 0 }

/** Who is on the screen: a flat character whose pictures are installed, or null for the 3D figure. */
export function whoIs({ look, character }: Pick<Settings, 'look' | 'character'>, installed: readonly Character[] = CHARACTERS): Character | null {
  if (look !== '2d') return null
  return installed.includes(character) ? character : installed[0] ?? null
}
export const infoOf = (who: Character | null): CharacterInfo => (who ? CHARACTER_INFO[who] : MATE)
