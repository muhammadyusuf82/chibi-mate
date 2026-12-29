import type { Lang } from '../shared/types'

const NUMBERS = new Map<string, number>()
const teach = (n: number, words: string) => words.split(' ').forEach(w => NUMBERS.set(w, n))
;[
  'ноль zero', 'один одна одну one', 'два две пару two couple', 'три three', 'четыре four', 'пять five', 'шесть six',
  'семь seven', 'восемь eight', 'девять nine', 'десять ten', 'одиннадцать eleven', 'двенадцать twelve',
  'тринадцать thirteen', 'четырнадцать fourteen', 'пятнадцать fifteen', 'шестнадцать sixteen',
  'семнадцать seventeen', 'восемнадцать eighteen', 'девятнадцать nineteen'
].forEach((words, n) => teach(n, words))
teach(20, 'двадцать twenty'); teach(30, 'тридцать thirty'); teach(40, 'сорок forty'); teach(50, 'пятьдесят fifty')
teach(1.5, 'полтора полторы')

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE
const UNITS: [RegExp, number][] = [
  [/^(секунд[ауы]?|сек|seconds?|sec)$/, SECOND],
  [/^(минут[ауы]?|минутк[ауи]|мин|minutes?|min)$/, MINUTE],
  [/^(часа?|часов|часик|hours?|hr)$/, HOUR]
]
const unitOf = (t: string) => UNITS.find(([re]) => re.test(t))?.[1]
const isDigits = (t: string | undefined) => t !== undefined && /^\d{1,5}$/.test(t)

/** Speech recognition writes "1,5"; tokens have no punctuation, so the fraction travels as "1p5". */
export const markDecimals = (s: string) => s.replace(/(\d)[.,](?=\d)/g, '$1p')
const decimal = (t: string) => (/^\d{1,5}p\d{1,3}$/.test(t) ? Number(t.replace('p', '.')) : null)

export const isNumber = (t: string) => isDigits(t) || decimal(t) !== null || NUMBERS.has(t)
export const isUnit = (t: string) => unitOf(t) !== undefined || t === 'полчаса' || t === 'полминуты'
const JOINTS = ['и', 'с', 'and', 'a', 'an', 'half', 'половиной']
/** Made of numbers and units only, whether or not it adds up. */
export const isAboutTime = (t: string) => isNumber(t) || isUnit(t) || JOINTS.includes(t)

/** "полтора часа", "1 hour 20 minutes", "5 минут" → milliseconds; null when it is not a duration at all. */
export function parseDuration(tokens: string[]): number | null {
  let total = 0
  let value: number | null = null
  let lastUnit = 0
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!
    const unit = unitOf(t)
    if (unit) {
      total += (value ?? 1) * unit
      lastUnit = unit
      value = null
    } else if (t === 'полчаса') { total += HOUR / 2; lastUnit = HOUR }
    else if (t === 'полминуты') { total += MINUTE / 2; lastUnit = MINUTE }
    else if ((t === 'half' || t === 'половиной') && lastUnit) total += lastUnit / 2
    else if (t === 'half') value = 0.5
    else if (isDigits(t)) {
      if (isDigits(tokens[i - 1])) return null // "5-10 минут"
      value = (value ?? 0) + Number(t)
    } else if (decimal(t) !== null) value = decimal(t)
    else if (NUMBERS.has(t)) value = (value ?? 0) + NUMBERS.get(t)!
    else if (!JOINTS.includes(t)) return null
  }
  // "час тридцать", "2 минуты 30": the last number is in the next smaller unit
  if (value !== null && lastUnit > SECOND) {
    total += value * (lastUnit / 60)
    value = null
  }
  return lastUnit && value === null ? Math.round(total) : null
}

const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10, h = n % 100
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many
}

/** In Russian this is the accusative: "на 1 минуту", "на 5 минут". */
export function formatDuration(ms: number, lang: Lang): string {
  const s = Math.round(ms / SECOND)
  const parts: [number, string, string[]][] = [
    [Math.floor(s / 3600), 'hour', ['час', 'часа', 'часов']],
    [Math.floor(s / 60) % 60, 'minute', ['минуту', 'минуты', 'минут']],
    [s % 60, 'second', ['секунду', 'секунды', 'секунд']]
  ]
  return parts.filter(([n]) => n > 0)
    .map(([n, en, ru]) => `${n} ${lang === 'ru' ? plural(n, ru[0]!, ru[1]!, ru[2]!) : en + (n === 1 ? '' : 's')}`)
    .join(' ')
}
