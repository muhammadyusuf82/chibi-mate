import type { ReplyKey } from '../../core/replies'
import type { Character } from '../../shared/settings'
import type { OwnSheet, Slot } from '../../shared/characters'
import type { CharacterCue, MoodLevel } from '../../shared/types'

/** The feelings there are stickers for. */
export const STICKERS = [
  'wave', 'like', 'done', 'cry', 'question', 'shock', 'love', 'pout',
  'teach', 'party', 'snack', 'sing', 'tears', 'calm', 'angry', 'search'
] as const
export type Sticker = (typeof STICKERS)[number]
export const FEELINGS = [...STICKERS, 'sleep'] as const
export type Feeling = (typeof FEELINGS)[number]

const BY_REPLY: Partial<Record<ReplyKey, Sticker>> = {
  timer: 'done', timerCancelled: 'done', opened: 'done', modelSwitched: 'done',
  timerDone: 'party', timerLate: 'party', joke: 'party',
  greet: 'wave', bye: 'wave', wake: 'wave', chat: 'like', praise: 'like', thanks: 'love', apology: 'love', dance: 'sing',
  insulted: 'cry', swearing: 'shock', refuse: 'pout', refused: 'pout', refuseOffended: 'angry',
  notHeard: 'question', listening: 'question', timerNeedsDuration: 'question', modelOptions: 'question', modelNeedsKey: 'question',
  appNotFound: 'question', noTimers: 'question', speechNotReady: 'question', 'no-key': 'question', 'bad-key': 'question',
  'no-credit': 'tears', quota: 'tears', 'rate-limit': 'tears', 'daily-limit': 'tears', 'no-model': 'tears', region: 'tears',
  offline: 'tears', failed: 'tears', noMic: 'tears', speechFailed: 'tears'
}

/** `variant` alternates, so that petting does not always look the same. */
export function pickSticker(s: { cue: CharacterCue; mood: MoodLevel; reply: ReplyKey | null; variant: number }): Feeling {
  switch (s.cue) {
    case 'held': case 'fall': return 'shock'
    case 'listen': return 'question'
    case 'think': return 'search'
  }
  const replied = s.reply && BY_REPLY[s.reply]
  if (replied) return replied
  switch (s.cue) {
    case 'talk': return 'teach'
    case 'wave': return 'wave'
    case 'refuse': return 'pout'
    case 'hurt': return 'cry'
    case 'dance': return 'sing'
    case 'happy': return s.variant % 2 ? 'like' : 'love'
    case 'sleep': return 'sleep'
  }
  if (s.mood === 'offended' || s.mood === 'grumpy') return 'angry'
  return s.cue === 'sit' ? 'snack' : 'calm'
}

/** One character: its files, and which of them shows each feeling; several take turns. */
export interface Sheet {
  files: readonly string[]
  picture: Record<Feeling, string | readonly string[]>
  /** Where "z z z" starts, counted from between the feet. */
  snore: { x: number; y: number }
  /** The sleeping picture is another one with its sides cut away. */
  curled?: boolean
}

export const SHEETS: Record<Character, Sheet> = {
  hat: {
    files: STICKERS,
    // asleep it is curled up under the hat: the crying picture without the tears
    picture: { ...(Object.fromEntries(STICKERS.map(s => [s, s])) as Record<Sticker, string>), sleep: 'cry' },
    snore: { x: 52, y: -112 },
    curled: true
  },
  horns: { // five pictures for everything
    files: ['guard', 'question', 'dots', 'victory', 'doze'],
    picture: {
      calm: 'guard', angry: 'guard',
      question: 'question',
      search: 'dots', shock: 'dots', tears: 'dots', cry: 'dots', pout: 'dots',
      wave: 'victory', like: 'victory', done: 'victory', love: 'victory', party: 'victory', sing: 'victory', teach: 'victory',
      snack: 'doze', sleep: 'doze'
    },
    snore: { x: 58, y: -120 }
  },
  green: { // six pictures: four stickers, and two of them once more without their "!" and "?"
    files: ['guard', 'alert', 'flame', 'hood', 'cosy', 'flask'],
    picture: {
      calm: 'guard', angry: 'guard',
      shock: 'alert', cry: 'alert', pout: 'alert', tears: 'alert',
      question: 'hood',
      search: 'flask', teach: 'flask',
      wave: 'flame', like: 'flame', done: 'flame', love: 'flame', party: 'flame', sing: 'flame',
      snack: 'cosy', sleep: 'cosy'
    },
    snore: { x: 56, y: -118 }
  }
}

const SLOT_OF: Record<Feeling, Slot> = {
  calm: 'calm', angry: 'angry', teach: 'talk', search: 'think', question: 'ask', shock: 'surprised',
  cry: 'sad', tears: 'sad', pout: 'angry', snack: 'rest', sleep: 'rest',
  wave: 'happy', like: 'happy', love: 'happy', done: 'happy', party: 'happy', sing: 'happy'
}
/** What stands in for an occasion the user has left empty; in the end everything is the calm picture. */
const INSTEAD: Record<Slot, Slot[]> = {
  calm: [], happy: ['talk'], talk: ['happy'], think: ['ask'], ask: ['think', 'surprised'], surprised: ['ask', 'sad'], sad: ['surprised'], angry: ['sad'], rest: []
}

/** The sheet of a character made by the user. */
export function sheetOf({ count, slots }: Pick<OwnSheet, 'count' | 'slots'>): Sheet {
  const pictures = (slot: Slot): string[] => {
    const found = [slot, ...INSTEAD[slot], 'calm' as const].map(s => slots[s]).find(p => p.length > 0) ?? [0]
    return found.map(String)
  }
  return {
    files: Array.from({ length: count }, (_, i) => String(i)),
    picture: Object.fromEntries(FEELINGS.map(f => [f, pictures(SLOT_OF[f])])) as Record<Feeling, string[]>,
    snore: { x: 56, y: -118 }
  }
}
