import {
  ADDRESS, APOLOGY, FILLERS, INSULT, LINKS, NEGATIONS, PLEASE, PRAISE, RUDE_ORDER_STEMS, RUDE_ORDERS, SWEAR, THANKS,
  type WordList
} from './lexicon'
import { tokenize } from './text'

export type PolitenessSignal = 'please' | 'thanks' | 'praise' | 'apology' | 'swear' | 'insult'

const split = (phrases: string[]) => phrases.map(p => p.split(' ')).sort((a, b) => b.length - a.length)
const POLITE: [PolitenessSignal, string[][]][] = [
  ['please', split(PLEASE)], ['thanks', split(THANKS)], ['praise', split(PRAISE)], ['apology', split(APOLOGY)]
]
const ORDERS = split(RUDE_ORDERS)
const SOCIAL = split([PLEASE, THANKS, PRAISE, APOLOGY, RUDE_ORDERS, FILLERS].flat())

const matcher = ({ words, stems = [], except = [] }: WordList) => {
  const exact = new Set(words), not = new Set(except)
  return (t: string) => !not.has(t) && (exact.has(t) || stems.some(s => t.startsWith(s)))
}
const isSwear = matcher(SWEAR)
const isInsult = matcher(INSULT)
const isRudeOrder = (t: string) => RUDE_ORDER_STEMS.some(s => t.startsWith(s))

const phraseAt = (t: string[], i: number, p: string[]) => p.every((w, k) => t[i + k] === w)
const findPhrase = (t: string[], list: string[][]) => t.findIndex((_, i) => list.some(p => phraseAt(t, i, p)))
const negated = (t: string[], i: number) => t.slice(Math.max(0, i - 2), i).some(w => NEGATIONS.has(w))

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
    t.some((w, i) => (isInsult(w) || isSwear(w)) && !negated(t, i) && aimedAtMe(t, i))
  ) found.add('insult')
  else if (t.some(isSwear)) found.add('swear')
  return found
}

/** What is being asked, without politeness, rudeness and filler words. */
export function stripSocial(tokens: string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < tokens.length;) {
    const phrase = SOCIAL.find(p => phraseAt(tokens, i, p))
    if (phrase) i += phrase.length
    else {
      const w = tokens[i++]!
      if (!isSwear(w) && !isInsult(w) && !isRudeOrder(w)) out.push(w)
    }
  }
  return out
}

/** True when the phrase only expresses an attitude ("ты дурак", "спасибо") and asks for nothing. */
export function isOnlySocial(s: string): boolean {
  return readPoliteness(s).size > 0 && stripSocial(tokenize(s)).every(w => ADDRESS.has(w) || LINKS.has(w))
}
