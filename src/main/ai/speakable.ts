/** "…, says the site ([site.com](https://…))": some services put their sources into the text, and nobody wants to hear them. */
const clean = (s: string): string => s
  .replace(/\s*\((?:\[[^\]]*\]\((?:[^()\s]|\([^()]*\))*\)[,;\s]*)+\)/g, '')
  .replace(/\[([^\]]*)\]\((?:[^()\s]|\([^()]*\))*\)/g, '$1')

/** A bracket may stay open this long before we decide it is only a bracket. */
const PATIENCE = 1500

/** Where a link may still be on its way; everything before may be shown. */
function settled(s: string): number {
  for (const m of s.matchAll(/\s*[([]/g)) {
    let depth = 0, i = m.index
    for (; i < s.length; i++) {
      if ('(['.includes(s[i]!)) depth++
      else if (')]'.includes(s[i]!) && --depth === 0) break
    }
    // closed, and what follows a square bracket is known: no address any more
    const done = i < s.length && (s[i] === ')' || i + 1 < s.length && s[i + 1] !== '(')
    if (!done) return s.length - m.index > PATIENCE ? s.length : m.index
  }
  return s.length - /\s*$/.exec(s)![0].length // the space before a bracket goes away together with it
}

/** Turns what the service writes into what can be read aloud, piece by piece. */
export class Speakable {
  #rest = ''
  #gap = false
  /** Everything passed on so far. */
  text = ''
  #onText: (delta: string) => void

  constructor(onText: (delta: string) => void) {
    this.#onText = onText
  }

  /** What comes next is a new remark: after a search or a tool the service does not begin with a space. */
  pause(): void { this.#gap = true }

  add(delta: string): void {
    if (!delta) return
    const before = this.text + this.#rest
    const space = this.#gap && before !== '' && !/\s$/.test(before) && !/^[\s.,;:!?)]/.test(delta) ? ' ' : ''
    this.#gap = false
    this.#rest = clean(this.#rest + space + delta)
    const to = settled(this.#rest)
    this.#pass(this.#rest.slice(0, to))
    this.#rest = this.#rest.slice(to)
  }

  end(): void {
    this.#pass(this.#rest)
    this.#rest = ''
  }

  #pass(s: string): void {
    if (!s) return
    this.text += s
    this.#onText(s)
  }
}
