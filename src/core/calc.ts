/** Sums said aloud or written: "двадцать пять умножить на четыре", "15% of 200", "(2 + 2) * 2". */
export interface Sum {
  /** null when there is no answer: division by zero, or too large. */
  value: number | null
  /** The same with signs, for people to read. */
  shown: string
  /** What to press on a simple calculator; null when its order of operations would give another answer. */
  keys: string[] | null
}

type Op = '+' | '-' | '*' | '/' | '^'
type Item = number | Op | '(' | ')' | '%' | 'sqrt' | 'half'
const MAX_LENGTH = 300

const WORDS = new Map<string, number>()
const teach = (step: number, from: number, words: string) => words.split(' | ').forEach((same, i) => same.split(' ').forEach(w => WORDS.set(w, from + i * step)))
teach(1, 0, 'ноль нуль ноля zero | один одна одну одного one | два две двух two | три трех three | четыре четырех four | пять пяти five | шесть шести six | семь семи seven | восемь восьми eight | девять девяти nine | десять десяти ten | одиннадцать eleven | двенадцать twelve | тринадцать thirteen | четырнадцать fourteen | пятнадцать fifteen | шестнадцать sixteen | семнадцать seventeen | восемнадцать eighteen | девятнадцать nineteen')
teach(10, 20, 'двадцать двадцати twenty | тридцать тридцати thirty | сорок сорока forty | пятьдесят пятидесяти fifty | шестьдесят шестидесяти sixty | семьдесят семидесяти seventy | восемьдесят восьмидесяти eighty | девяносто девяноста ninety')
teach(100, 100, 'сто ста | двести двухсот | триста трехсот | четыреста четырехсот | пятьсот пятисот | шестьсот шестисот | семьсот семисот | восемьсот восьмисот | девятьсот девятисот')
const SCALES: [RegExp, number][] = [[/^(тысяч[аиу]?|thousand)$/, 1e3], [/^(миллион(а|ов)?|million)$/, 1e6], [/^(миллиард(а|ов)?|billion)$/, 1e9]]

const START = '(?<![\\p{L}\\p{N}])', END = '(?![\\p{L}\\p{N}])'
const word = (alternatives: string) => new RegExp(`${START}(?:${alternatives})${END}`, 'gu')
/** Said around the sum, not a part of it. */
const AROUND = word([
  'пожалуйста|please|thanks|спасибо', 'можешь|можете|сможешь|(?:can|could|would|will) you', 'скажи(?: мне)?|tell me|подскажи|а|ну|так|hey|ok|okay',
  '(?:на|с) калькулятор[ео]м?|(?:on|with|using) (?:the |a )?calculator|(?:открой|open)(?: the)? (?:калькулятор|calculator) (?:и|and)',
  'сколько(?: это)?(?: будет| получится)?|посчитай|сосчитай|подсчитай|вычисли|реши(?: пример)?|чему равн[оаы]|calculate|compute|solve|work out|count|what is|whats|how much is|how much',
  'равно|равняется|equals?(?: to)?|is'
].join('|'))
/** "Subtract 5 from 10" names the numbers in another order than "10 minus 5". */
const ORDERS: [RegExp, string][] = [
  [/^\s*(?:вычти|отними|subtract|take)\s+(.+?)\s+(?:из|от|from)\s+(.+)$/u, '$2 - $1'],
  [/^\s*(?:прибавь|добавь|add)\s+(.+?)\s+(?:к|to|и|and)\s+(.+)$/u, '$2 + $1'],
  [/^\s*сложи\s+(.+?)\s+и\s+(.+)$/u, '$1 + $2'],
  [/^\s*(?:умножь|помножь|multiply)\s+(.+?)\s+(?:на|by)\s+(.+)$/u, '$1 * $2'],
  [/^\s*(?:раздели|подели|divide)\s+(.+?)\s+(?:на|by)\s+(.+)$/u, '$1 / $2']
]
const SIGNS: [RegExp, string][] = [
  [word('(?:квадратн(?:ый|ого) )?кор(?:ень|ня)(?: квадратный)? из|(?:the )?square root of|root of|sqrt'), ' √ '],
  [word('половина от|half of'), ' ½ '],
  [word('в квадрате|squared'), ' ^ 2 '], [word('в кубе|cubed'), ' ^ 3 '],
  [word('в степени|to the power(?: of)?'), ' ^ '],
  [word('(?:процент(?:а|ов)?|percent) (?:от|of|из)'), ' % * '], [/%\s*(?:от|of|из)(?![\p{L}])/gu, ' % * '], [word('процент(?:а|ов)?|percent'), ' % '],
  [word('(?:умножить|умноженное|умножено|помножить|помноженное) на|multiplied by|times'), ' * '],
  [word('(?:разделить|деленное|делить|поделить|разделенное) на|divided by|over'), ' / '],
  [word('плюс|прибавить|plus'), ' + '], [word('минус|отнять|вычесть|minus'), ' - '],
  [/(?<=[\d)]\s*)[xх×](?=\s*[\d(])/gu, ' * '], [/[·∙]/g, ' * '], [/[÷:]/g, ' / '], [/[−–—]/g, ' - '],
  [/(?<=[\d)]\s*)(?<!\p{L})на(?!\p{L})(?=\s*[\d(])/gu, ' * ']
]

export function calculate(said: string): Sum | null {
  if (said.length > MAX_LENGTH) return null
  let s = said.toLowerCase().replaceAll('ё', 'е').replace(/['’`"«»?!]/g, '').replace(/[.,;=\s]+$/, '')
    .replace(/(\d),(?=\d)/g, '$1.').replace(/,/g, ' ').replace(/(?<=\d)[ \u00a0](?=\d{3}(?!\d))/g, '')
    .replace(AROUND, ' ').replace(/=/g, ' ')
  for (const [re, by] of ORDERS) s = s.replace(re, by)
  for (const [re, by] of SIGNS) s = s.replace(re, by)
  const items = read(s)
  if (!items || !items.some((x, i) => typeof x === 'string' && (i > 0 || x === 'sqrt' || x === 'half'))) return null
  const value = evaluate(items)
  if (value === undefined) return null
  const rounded = Number(value.toPrecision(12))
  const possible = Number.isFinite(value) && Math.abs(value) < 1e15
  return { value: possible ? rounded : null, shown: show(items), keys: possible ? keysFor(items) : null }
}

/** Splits into numbers and signs, putting numerals said in words together; null at the first strange word. */
function read(s: string): Item[] | null {
  const items: Item[] = []
  // `last` is the rank of the numeral before: hundreds 3, tens 2, the rest 1
  let total = 0, part = 0, last = Infinity, inWords = false
  const flush = () => { if (inWords) items.push(total + part); total = part = 0; last = Infinity; inWords = false }
  for (const t of s.match(/\d+(?:\.\d+)?|\p{L}+|\S/gu) ?? []) {
    const n = WORDS.get(t)
    const scale = SCALES.find(([re]) => re.test(t))?.[1]
    if (n !== undefined) {
      // "двадцать пять" is one number, "два два" is not
      const rank = n >= 100 ? 3 : n >= 20 ? 2 : 1
      if (inWords && rank >= last) return null
      part += n; last = rank; inWords = true
    } else if (t === 'hundred' && inWords && part > 0 && part < 10) { part *= 100; last = 3 }
    else if (scale) {
      const before = items.at(-1)
      if (!inWords && typeof before === 'number') { items.pop(); part = before } // "5 тысяч"
      total += (part || 1) * scale; part = 0; last = Infinity; inWords = true
    } else if ((t === 'and' || t === 'и') && inWords) continue // "three hundred and five"
    else {
      flush()
      if (/^\d/.test(t)) items.push(Number(t))
      else if ('+-*/^()%'.includes(t)) items.push(t as Item)
      else if (t === '√') items.push('sqrt')
      else if (t === '½') items.push('half')
      else return null
    }
  }
  flush()
  return items
}

/** undefined when the signs do not make a sum; NaN or Infinity when it has no answer. */
function evaluate(items: Item[]): number | undefined {
  let at = 0
  let wrong = false
  const fail = () => { wrong = true; return NaN }
  const take = (x: Item) => items[at] === x && !!++at

  const atom = (): number => {
    const x = items[at++]
    if (typeof x === 'number') return x
    if (x === '(') { const v = sum(); return take(')') ? v : fail() }
    if (x === 'sqrt') return Math.sqrt(atom())
    if (x === 'half') return atom() / 2
    return fail()
  }
  const power = (): number => {
    const base = atom()
    return take('^') ? base ** signed(power) : base
  }
  const signed = (next: () => number): number => (take('-') ? -next() : next())
  const percent = (): { v: number; share: boolean } => {
    const v = signed(power)
    return take('%') ? { v: v / 100, share: true } : { v, share: false }
  }
  const product = (): { v: number; share: boolean } => {
    let { v, share } = percent()
    for (;;) {
      if (take('*')) v *= percent().v
      else if (take('/')) { const by = percent().v; v = by === 0 ? NaN : v / by }
      else return { v, share }
      share = false
    }
  }
  function sum(): number {
    let v = product().v
    for (;;) {
      const sign = take('+') ? 1 : take('-') ? -1 : 0
      if (!sign) return v
      const next = product()
      v += sign * (next.share ? v * next.v : next.v) // 200 + 10% is 220
    }
  }
  const v = sum()
  return wrong || at < items.length ? undefined : v
}

const SHOWN: Partial<Record<string, string>> = { '*': '×', '/': '÷', '-': '−', sqrt: '√', half: '½ ×' }
const show = (items: Item[]) => items.map(x => SHOWN[x] ?? String(x)).join(' ').replace(/ (%|\))/g, '$1').replace(/(√|\() /g, '$1')

function keysFor(items: Item[]): string[] | null {
  const digits = (n: number) => [...String(n)]
  if (items.length === 2 && items[0] === 'sqrt' && typeof items[1] === 'number') return [...digits(items[1]), 'sqrt']
  if (items.length === 3 && typeof items[0] === 'number' && items[1] === '^' && items[2] === 2) return [...digits(items[0]), 'sqr']
  const keys: string[] = []
  let added = false
  for (const [i, x] of items.entries()) {
    if (i % 2 === 0) {
      if (typeof x !== 'number' || !/^[\d.]+$/.test(String(x))) return null
      keys.push(...digits(x))
    } else {
      if (x !== '+' && x !== '-' && x !== '*' && x !== '/') return null
      if (x === '+' || x === '-') added = true
      else if (added) return null // the simple calculator would add first
      keys.push(x)
    }
  }
  return [...keys, '=']
}
