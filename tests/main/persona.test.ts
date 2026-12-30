import { personaFor } from '../../src/main/ai/persona'

test('AI говорит от имени выбранного персонажа', () => {
  const p = personaFor('claude', { ru: 'Анакса', en: 'Anaxa' })
  expect(p).toMatch(/You are Anaxa \(in Russian: Анакса\)/)
  expect(p).not.toMatch(/You are Mate/)
})
