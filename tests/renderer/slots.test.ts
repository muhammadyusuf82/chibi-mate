import { SLOTS } from '../../src/shared/characters'
import { FEELINGS, sheetOf } from '../../src/renderer/companion/stickers'
import { guess, noSlots, toggled, without } from '../../src/renderer/settings/slots'

test('файлы с понятными именами расставляются сами', () => {
  const { slots, sure } = guess(['anaxa_happy.png', 'грустный.png', 'pic7.png', 'Sleep.webp'])
  expect(sure).toBe(true)
  expect(slots).toMatchObject({ happy: [0], sad: [1], calm: [2], rest: [3], angry: [] })
})
test('с листа картинки идут по порядку, и об этом говорится', () => {
  const { slots, sure } = guess(Array(11).fill('sheet.png'))
  expect(sure).toBe(false)
  expect(SLOTS.map(s => slots[s])).toEqual(SLOTS.map((_, i) => [i]))
  expect(guess(['one.png'])).toEqual({ sure: true, slots: { ...noSlots(), calm: [0] } })
})
test('убранная картинка пропадает из настроений, остальные сдвигаются', () =>
  expect(without({ ...noSlots(), calm: [0, 2], sad: [1] }, 1)).toEqual({ ...noSlots(), calm: [0, 1] }))
test('второй щелчок снимает выбор', () => {
  const on = toggled(noSlots(), 'sad', 3)
  expect(on.sad).toEqual([3])
  expect(toggled(on, 'sad', 3).sad).toEqual([])
})
test('для каждого чувства есть картинка, даже если выбрано одно настроение или ни одного', () => {
  for (const slots of [noSlots(), { ...noSlots(), calm: [1] }, { ...noSlots(), happy: [2], think: [0] }]) {
    const s = sheetOf({ count: 3, slots })
    for (const f of FEELINGS) for (const p of [s.picture[f]].flat()) expect(s.files).toContain(p)
  }
  const s = sheetOf({ count: 3, slots: { ...noSlots(), calm: [1], happy: [0, 2], think: [2] } })
  expect(s.picture).toMatchObject({ calm: ['1'], wave: ['0', '2'], teach: ['0', '2'], question: ['2'], sleep: ['1'], angry: ['1'] })
})
