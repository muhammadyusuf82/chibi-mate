import { SLOTS, type Slot, type Slots } from '../../shared/characters'

export const SLOT_NAMES: Record<Slot, { name: string; when: string }> = {
  calm: { name: 'Спокоен', when: 'просто стоит' },
  happy: { name: 'Рад', when: 'привет, похвала, танец, готово' },
  talk: { name: 'Отвечает', when: 'говорит на вопрос' },
  think: { name: 'Думает', when: 'ждёт ответ AI' },
  ask: { name: 'Слушает', when: 'слушает или не понял' },
  surprised: { name: 'Удивлён', when: 'его тащат мышкой' },
  sad: { name: 'Грустит', when: 'обидели или нет интернета' },
  angry: { name: 'Сердится', when: 'не в духе, отказывается' },
  rest: { name: 'Отдыхает', when: 'перекус и сон' }
}
const HINTS: Record<Slot, RegExp> = {
  calm: /calm|idle|neutral|normal|stand|default|спокой|обычн|стоит/, happy: /happy|joy|smile|love|wave|like|dance|рад|весел|счаст|улыб|привет/,
  talk: /talk|speak|teach|answer|говор|отвеч/, think: /think|search|дума/, ask: /ask|question|listen|confus|вопрос|слуша/,
  surprised: /surpris|shock|wow|удив|шок/, sad: /sad|cry|tear|груст|плач|слез/, angry: /angry|mad|pout|злой|зл[ио]|серд|обид/, rest: /sleep|rest|doze|snack|eat|сон|спит|отдых/
}
export const noSlots = (): Slots => Object.fromEntries(SLOTS.map(s => [s, []])) as unknown as Slots

/** A first guess: by the names of the files, otherwise simply in turn. `sure` tells which it was. */
export function guess(files: string[]): { slots: Slots; sure: boolean } {
  const slots = noSlots()
  if (files.length > 1 && new Set(files).size === files.length) {
    files.forEach((f, i) => { const s = SLOTS.find(s => HINTS[s].test(f.toLowerCase())); if (s) slots[s].push(i) })
    if (SLOTS.some(s => slots[s].length > 0)) {
      if (slots.calm.length === 0) {
        const free = files.findIndex((_, i) => !SLOTS.some(s => slots[s].includes(i)))
        slots.calm.push(Math.max(0, free))
      }
      return { slots, sure: true }
    }
  }
  SLOTS.forEach((s, i) => { if (i < files.length) slots[s].push(i) })
  return { slots, sure: files.length < 2 }
}

/** Picture `gone` was thrown away: the ones after it move up. */
export const without = (slots: Slots, gone: number): Slots =>
  Object.fromEntries(SLOTS.map(s => [s, slots[s].filter(i => i !== gone).map(i => (i > gone ? i - 1 : i))])) as unknown as Slots

export const toggled = (slots: Slots, slot: Slot, i: number): Slots =>
  ({ ...slots, [slot]: slots[slot].includes(i) ? slots[slot].filter(n => n !== i) : [...slots[slot], i] })
