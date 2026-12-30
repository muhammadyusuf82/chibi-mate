import { hear, initialMood, moodLevel, moodScore, pet, refuses, tire, type MoodState } from '../../src/core/mood'
import type { PolitenessSignal } from '../../src/core/politeness'

const T = new Date(2026, 11, 29, 14).getTime(), MIN = 60_000, H = 60 * MIN
const at = (p: number): MoodState => ({ ...initialMood(T), politeness: p })
const say = (s: MoodState, x: PolitenessSignal[], t = T) => hear(s, new Set(x), t).politeness

test('начало', () => expect(initialMood(T).politeness).toBe(10))
test('таблица очков', () => {
  expect(say(at(0), ['please'])).toBe(4)
  expect(say(at(0), ['please', 'thanks'])).toBe(10)
  expect(say(at(0), ['praise'])).toBe(8)
  expect(say(at(-60), ['apology'])).toBe(-50)
  expect(say(at(20), ['apology'])).toBe(22)
  expect(say(at(0), ['swear'])).toBe(-8)
  expect(say(at(0), ['insult'])).toBe(-20)
})
test('за одну фразу не больше -20, границы ±100', () => {
  expect(say(at(0), ['insult', 'swear'])).toBe(-20)
  expect(say(at(-95), ['insult'])).toBe(-100)
  expect(say(at(98), ['thanks'])).toBe(100)
})
test('без вежливости остывает только до нуля', () => {
  expect(say(at(5), [])).toBe(4)
  expect(say(at(0), [])).toBe(0)
  expect(say(at(-30), [])).toBe(-30)
})
test('частое спасибо не накручивает', () => {
  const a = hear(at(0), new Set(['thanks']), T)
  expect(say(a, ['thanks'], T + 30_000)).toBeCloseTo(6, 0)
  expect(say(a, ['thanks'], T + 61_000)).toBeCloseTo(12, 0)
})
test('возврат к нулю 4 в час; часы назад не ломают', () => {
  expect(moodScore(at(-80), T + 5 * H)).toBe(-60)
  expect(moodScore(at(-80), T + 48 * H)).toBe(0)
  expect(moodScore(at(-80), T - 5 * H)).toBe(-80)
})
test('без грубости не бывает ворчливым', () => {
  const night = new Date(2026, 11, 29, 2).getTime()
  let s: MoodState = { ...initialMood(night), politeness: 0 }
  for (let i = 0; i < 20; i++) s = tire(s, night)
  expect(moodScore(s, night)).toBe(-15)
  expect(moodLevel(s, night)).toBe('neutral')
})
test('усталость проходит по одному в минуту', () => {
  const s = tire(tire(at(0), T), T)
  expect(moodScore(s, T)).toBe(-4)
  expect(moodScore(s, T + 3 * MIN)).toBe(-1)
})
test('поглаживание радует 10 минут', () => {
  const s = pet(at(0), T)
  expect(moodScore(s, T + 9 * MIN)).toBe(10)
  expect(moodScore(s, T + 11 * MIN)).toBe(0)
})
test.each([[50, 'joyful'], [49, 'friendly'], [15, 'friendly'], [14, 'neutral'], [-15, 'neutral'], [-16, 'grumpy'], [-50, 'grumpy'], [-51, 'offended']] as const)(
  '%i → %s', (p, l) => expect(moodLevel(at(p), T)).toBe(l))
test('отказы', () => {
  expect(refuses('friendly', false, () => 0)).toBe(false)
  expect(refuses('grumpy', false, () => 0.39)).toBe(true)
  expect(refuses('grumpy', false, () => 0.4)).toBe(false)
  expect(refuses('grumpy', true, () => 0)).toBe(false)
  expect(refuses('offended', true, () => 0.99)).toBe(true)
})
test('обидчивый обижается сильнее, отходчивый слабее, а доброе слово радует одинаково', () => {
  const after = (x: PolitenessSignal[], temper: 'calm' | 'normal' | 'touchy') => hear(at(0), new Set(x), T, temper).politeness
  expect((['calm', 'normal', 'touchy'] as const).map(t => after(['insult', 'swear'], t))).toEqual([-10, -20, -30])
  expect((['calm', 'normal', 'touchy'] as const).map(t => after(['thanks'], t))).toEqual([6, 6, 6])
})
