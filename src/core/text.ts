import type { Lang } from '../shared/types'

/** Lower-cased words and numbers. JS `\b` ignores Cyrillic, so everything downstream compares whole tokens. */
export function tokenize(s: string): string[] {
  return s.toLowerCase().replaceAll('ё', 'е').replace(/['’`]/g, '').match(/[\p{L}\p{N}]+/gu) ?? []
}

export function detectLang(s: string): Lang {
  const cyrillic = s.match(/\p{Script=Cyrillic}/gu)?.length ?? 0
  const latin = s.match(/\p{Script=Latin}/gu)?.length ?? 0
  return cyrillic >= latin ? 'ru' : 'en'
}
