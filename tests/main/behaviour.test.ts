import { Behaviour, type Impulse } from '../../src/main/behaviour'
import type { MoodLevel } from '../../src/shared/types'

const MIN = 60_000
function live(level: MoodLevel, minutes: number, seed = 1) {
  let s = seed
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647
  const b = new Behaviour(random, 0)
  const seen: { at: number; what: Impulse }[] = []
  for (let t = 0; t <= minutes * MIN; t += 1000) { const what = b.tick(t, level); if (what) seen.push({ at: t, what }) }
  return { b, seen, kinds: new Set(seen.map(e => e.what.kind)) }
}
test('за несколько минут гуляет и сидит, а через 5 минут без общения засыпает', () => {
  const kinds = new Set([1, 2, 3, 4].flatMap(seed => [...live('friendly', 4.9, seed).kinds]))
  expect(kinds).toContain('walk'); expect(kinds).toContain('sit'); expect(kinds).not.toContain('sleep')
  const { seen } = live('friendly', 60)
  expect(seen.at(-1)).toMatchObject({ at: 5 * MIN, what: { kind: 'sleep' } })
})
test('паузы между занятиями от 20 до 60 секунд', () => {
  const at = [0, ...live('neutral', 4.9).seen.map(e => e.at)]
  at.slice(1).forEach((t, i) => { expect(t - at[i]!).toBeGreaterThanOrEqual(20_000); expect(t - at[i]!).toBeLessThanOrEqual(61_000) })
})
test('обиженный не гуляет и не машет', () => {
  for (const seed of [1, 2, 3, 4, 5]) { const { kinds } = live('offended', 4.9, seed); expect(kinds).not.toContain('walk'); expect(kinds).not.toContain('wave') }
})
test('общение будит и откладывает сон', () => {
  const { b } = live('friendly', 10)
  expect(b.touch(10 * MIN)).toBe('woke')
  expect(b.touch(10 * MIN + 1)).toBe('awake')
  expect(b.tick(10 * MIN + 2000, 'friendly')).toBeNull()
})
test('радостный машет сам', () => {
  let s = 7
  const b = new Behaviour(() => (s = (s * 16807) % 2147483647) / 2147483647, 0)
  let waves = 0
  for (let t = 0; t <= 60 * MIN; t += 1000) { if (t % (4 * MIN) === 0) b.touch(t); if (b.tick(t, 'joyful')?.kind === 'wave') waves++ }
  expect(waves).toBeGreaterThanOrEqual(5); expect(waves).toBeLessThanOrEqual(12)
})
test('в 2D не гуляет, но занятия меняет', () => {
  const b = new Behaviour(() => 0.1, 0)
  const kinds = new Set<string>()
  for (let t = 0; t < 4.9 * MIN; t += 1000) { const i = b.tick(t, 'friendly', false); if (i) kinds.add(i.kind) }
  expect(kinds).not.toContain('walk'); expect(kinds).toContain('sit')
})
