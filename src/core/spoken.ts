import type { Lang } from '../shared/types'

const RU = 'ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать'.split(' ')
const EN = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const RU_TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят']
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty']

/** 0 to 59. */
const inWords = (n: number, ones: string[], tens: string[]) =>
  n < 20 ? ones[n]! : [tens[Math.floor(n / 10)], n % 10 ? ones[n % 10] : ''].filter(Boolean).join(' ')

function clock(hours: number, minutes: number, lang: Lang, half: string): string {
  if (lang === 'ru') {
    const h = inWords(hours, RU, RU_TENS)
    return minutes === 0 ? `${h} ноль-ноль` : `${h} ${minutes < 10 ? 'ноль ' : ''}${inWords(minutes, RU, RU_TENS)}`
  }
  const h = inWords(hours, EN, EN_TENS)
  if (minutes > 0) return `${h} ${minutes < 10 ? 'oh ' : ''}${inWords(minutes, EN, EN_TENS)}${half}`
  return half ? h + half : hours > 0 && hours <= 12 ? `${h} o'clock` : `${h} hundred`
}

/** The text as the voice should read it: the clock in words, and no tags, which the voice takes for sounds. */
export function spoken(text: string, lang: Lang): string {
  return text
    .replace(/<\/?[a-z][^<>]*>/gi, ' ').replace(/ {2,}/g, ' ').trim()
    .replace(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])( [ap]\.?m\b)?/gi,
      (_, h: string, m: string, half = '') => clock(Number(h), Number(m), lang, half))
}
