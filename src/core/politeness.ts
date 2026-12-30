import {
  ADDRESS, APOLOGY, CALLS, DENIALS, FILLERS, INSULT, LINKS, NAME_CALLING, NAMES, NEGATIONS, PLEASE, PRAISE, RUDE_ORDER_WORDS,
  RUDE_ORDERS, SWEAR, THANKS, type WordList
} from './lexicon'
import { tokenize } from './text'

export type PolitenessSignal = 'please' | 'thanks' | 'praise' | 'apology' | 'swear' | 'insult'

const split = (phrases: string[]) => phrases.map(p => p.split(' ')).sort((a, b) => b.length - a.length)
const POLITE: [PolitenessSignal, string[][]][] = [
  ['please', split(PLEASE)], ['thanks', split(THANKS)], ['praise', split(PRAISE)], ['apology', split(APOLOGY)]
]
const ORDERS = split(RUDE_ORDERS)
const DENIED = split(DENIALS)
const SOCIAL = split([PLEASE, THANKS, PRAISE, APOLOGY, RUDE_ORDERS, FILLERS].flat())
const CHARACTER_NAMES = split(NAMES)
const DECORATION = split([PLEASE, THANKS, FILLERS].flat())

const matcher = ({ words, stems = [] }: WordList) => {
  const exact = new Set(words)
  return (t: string) => exact.has(t) || stems.some(s => t.startsWith(s))
}
const isSwear = matcher(SWEAR)
const isInsult = matcher(INSULT)
const isNameCalling = matcher(NAME_CALLING)
const isRudeOrder = (t: string) => RUDE_ORDER_WORDS.has(t)

const phraseAt = (t: string[], i: number, p: string[]) => p.every((w, k) => t[i + k] === w)
const findPhrase = (t: string[], list: string[][]) => t.findIndex((_, i) => list.some(p => phraseAt(t, i, p)))
const negated = (t: string[], i: number) =>
  t.slice(Math.max(0, i - 2), i).some(w => NEGATIONS.has(w)) || findPhrase(t.slice(0, i), DENIED) >= 0

/** "ты такой дурак", "you are so dumb", "дурак ты": only links may stand between the word and "you". */
function aimedAtMe(t: string[], i: number): boolean {
  for (let k = i - 1; k >= Math.max(0, i - 3); k--) {
    if (ADDRESS.has(t[k]!)) return true
    if (!LINKS.has(t[k]!)) break
  }
  return ADDRESS.has(t[i + 1] ?? '') && i + 2 >= t.length
}

export function readPoliteness(s: string): Set<PolitenessSignal> {
  const t = tokenize(s)
  const found = new Set<PolitenessSignal>()
  for (const [signal, list] of POLITE) {
    const i = findPhrase(t, list)
    if (i >= 0 && !(signal === 'praise' && negated(t, i))) found.add(signal)
  }

  // "Открой браузер, идиот": a clause made of nothing but an insult is addressed to the listener.
  const calledNames = s.split(/[.,!?;:—–]+/).map(tokenize).some(c =>
    c.some(isInsult) && c.every(w => isInsult(w) || isSwear(w) || LINKS.has(w)))

  if (
    calledNames || findPhrase(t, ORDERS) >= 0 || t.some((w, i) => isRudeOrder(w) && !negated(t, i)) ||
    t.some((w, i) => (isInsult(w) || isNameCalling(w)) && !negated(t, i) && aimedAtMe(t, i))
  ) found.add('insult')
  else if (t.some(isSwear)) found.add('swear')
  return found
}

function without(tokens: string[], phrases: string[][]): string[] {
  const out: string[] = []
  for (let i = 0; i < tokens.length;) {
    const phrase = phrases.find(p => phraseAt(tokens, i, p))
    if (phrase) i += phrase.length
    else out.push(tokens[i++]!)
  }
  return out
}

/** What is being asked, without politeness, rudeness and filler words. */
export const stripSocial = (tokens: string[]): string[] =>
  without(tokens, SOCIAL).filter(w => !isSwear(w) && !isInsult(w) && !isRudeOrder(w))

/** "Дань Хэн, который час": the name only says who is meant. In the middle of a phrase it stays: there it is what the question is about. `own` are names given by the user, in tokens. */
export function dropName(t: string[], own: string[] = []): string[] {
  const names = own.length ? [...split(own), ...CHARACTER_NAMES] : CHARACTER_NAMES
  const first = names.find(p => phraseAt(t, 0, p))
  if (first) return t.slice(first.length)
  const last = names.find(p => p.length <= t.length && phraseAt(t, t.length - p.length, p))
  return last ? t.slice(0, -last.length) : t
}

/** Drops only "please", "thanks" and fillers. Every word that may be what the question is about stays: "чем питается осёл". */
export const stripDecoration = (tokens: string[]): string[] => without(tokens, DECORATION)

/** "Эй!", "ну", "хм": somebody calls, or the microphone caught a noise. */
export const isOnlyCall = (s: string, own?: string[]): boolean =>
  readPoliteness(s).size === 0 && dropName(stripSocial(tokenize(s)), own).every(w => CALLS.has(w))

/** True when the phrase only expresses an attitude ("ты дурак", "спасибо") and asks for nothing. */
export function isOnlySocial(s: string, own?: string[]): boolean {
  return readPoliteness(s).size > 0 && dropName(stripSocial(tokenize(s)), own).every(w => ADDRESS.has(w) || LINKS.has(w))
}
