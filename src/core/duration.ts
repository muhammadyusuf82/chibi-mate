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

export const isNumber = (t: string) => isDigits(t) || NUMBERS.has(t)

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
      // speech recognition writes 1.5 as "1,5", which arrives here as two tokens
      if (isDigits(tokens[i - 1]) && value !== null) value += Number(`0.${t}`)
      else value = (value ?? 0) + Number(t)
    } else if (NUMBERS.has(t)) value = (value ?? 0) + NUMBERS.get(t)!
    else if (!['и', 'с', 'and', 'a', 'an'].includes(t)) return null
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
