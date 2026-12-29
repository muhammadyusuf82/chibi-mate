import { readPoliteness, stripDecoration } from './politeness'
import { tokenize } from './text'

export interface CacheEntry { key: string; answer: string; at: number }

const TTL = 7 * 86_400_000
const MAX_ENTRIES = 500

const words = (s: string) => new Set(s.trim().split(/\s+/))
/** The answer changes with time. */
const VOLATILE = words(`
  сегодня сейчас завтра вчера недавно цена цены стоит стоят счет матч
  today now tonight tomorrow yesterday weather news latest current currently price prices cost score recent
`)
const VOLATILE_STEMS = ['погод', 'курс', 'новост', 'последн', 'текущ', 'свеж']
/** The question leans on what was said before, or on who is asking. */
const CONTEXT = words(`
  он она оно они его ее их ему ей им это этот эта эти этого этой тот та те там туда такой такая
  подробнее еще дальше продолжи продолжай я мне меня мой моя мое мои мы нас
  he she it they him her them his hers their this that these those there more continue again i me my mine we us
`)
const FOLLOW_UP = words('а и но или тогда and but or so then')
/** Questions about polite words themselves must not lose those words. */
const ABOUT_WORDS = words('слово слова говорят говорить сказать значит означает перевести переводится word words say mean means translate')

const keyOf = (q: string) => stripDecoration(tokenize(q)).join(' ')

export function isCacheable(q: string): boolean {
  const t = stripDecoration(tokenize(q))
  if (t.length < 2 || FOLLOW_UP.has(t[0]!)) return false
  if (readPoliteness(q).size > 0 && t.some(w => ABOUT_WORDS.has(w))) return false
  return !t.some(w => VOLATILE.has(w) || CONTEXT.has(w) || VOLATILE_STEMS.some(s => w.startsWith(s)))
}

/** Remembers answers to questions that differ only in case, punctuation and politeness. Word order counts. */
export class AnswerCache {
  #entries: Map<string, CacheEntry>

  constructor(entries: CacheEntry[] = []) {
    this.#entries = new Map(entries.map(e => [e.key, e]))
  }

  get(q: string, now: number, scope = ''): string | null {
    if (!isCacheable(q)) return null
    const e = this.#entries.get(`${scope}|${keyOf(q)}`)
    return e && now - e.at <= TTL ? e.answer : null
  }

  put(q: string, answer: string, now: number, scope = ''): void {
    const key = `${scope}|${keyOf(q)}`
    this.#entries.delete(key)
    this.#entries.set(key, { key, answer, at: now })
    while (this.#entries.size > MAX_ENTRIES) this.#entries.delete(this.#entries.keys().next().value!)
  }

  toJSON(): CacheEntry[] {
    return [...this.#entries.values()]
  }
}
