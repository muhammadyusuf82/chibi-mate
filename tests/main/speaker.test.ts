import { Speaker, type VoiceOrder } from '../../src/main/speech/speaker'
import { BUILT_IN } from '../../src/shared/characters'
import type { Clip } from '../../src/shared/bridge'

function setup(o: { phase?: string; ask?: (v: VoiceOrder) => Promise<Clip> } = {}) {
  const asked: VoiceOrder[] = []
  const answer = o.ask ?? (async () => ({ pcm: new Float32Array(44_100), rate: 44_100 }))
  const model = { state: { phase: o.phase ?? 'ready' }, process: { ask: (v: VoiceOrder) => { asked.push(v); return answer(v) } } }
  return { speaker: new Speaker(model as never), asked }
}

test('у каждого персонажа свой голос: Пом-Пом 2, Дань Хэн 9, Анакса 10', async () => {
  const { speaker, asked } = setup()
  for (const who of ['hat', 'horns', 'green'] as const) await speaker.say('Привет', 'ru', { voice: BUILT_IN[who].voice, mood: 'neutral' })
  expect(asked.map(a => a.sid + 1)).toEqual([2, 9, 10])
})
test('настроение: в духе выше и быстрее, обижен ниже и медленнее', async () => {
  const { speaker, asked } = setup()
  const rate = async (mood: 'joyful' | 'neutral' | 'offended') => (await speaker.say('Привет', 'ru', { voice: 8, mood }))!.rate
  const [joyful, neutral, offended] = [await rate('joyful'), await rate('neutral'), await rate('offended')]
  expect(neutral).toBe(44_100)
  expect(joyful).toBeGreaterThan(neutral)
  expect(offended).toBeLessThan(neutral)
  const tempo = asked.map((a, i) => a.speed * [joyful, neutral, offended][i]!)
  expect(tempo[0]).toBeGreaterThan(tempo[1]!)
  expect(tempo[2]).toBeLessThan(tempo[1]!)
})
test('время произносится словами, смех добавляется в конце', async () => {
  const { speaker, asked } = setup()
  await speaker.say('Сейчас 14:05.', 'ru', { voice: 1, mood: 'neutral' })
  await speaker.say('Шутка.', 'ru', { voice: 1, mood: 'neutral', laugh: true })
  expect(asked.map(a => a.text)).toEqual(['Сейчас четырнадцать ноль пять.', 'Шутка. <laugh>'])
})
test('повтор звучит сразу, без новой работы', async () => {
  const { speaker, asked } = setup()
  await speaker.say('Привет', 'ru', { voice: 1, mood: 'neutral' })
  await speaker.say('Привет', 'ru', { voice: 1, mood: 'neutral' })
  expect(asked).toHaveLength(1)
})
test('нет модели, ошибка или нечего сказать: null, и ошибка не запоминается', async () => {
  const notReady = setup({ phase: 'download' })
  expect(await notReady.speaker.say('Привет', 'ru', { voice: 1, mood: 'neutral' })).toBeNull()
  expect(notReady.asked).toHaveLength(0)
  let fail = true
  const flaky = setup({ ask: async () => { if (fail) throw new Error('boom'); return { pcm: new Float32Array(9), rate: 44_100 } } })
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await flaky.speaker.say('Привет', 'ru', { voice: 1, mood: 'neutral' })).toBeNull()
  quiet.mockRestore()
  fail = false
  expect(await flaky.speaker.say('Привет', 'ru', { voice: 1, mood: 'neutral' })).not.toBeNull()
  expect(await flaky.speaker.say('…', 'ru', { voice: 1, mood: 'neutral' })).toBeNull()
})
test('голос завис: через 20 секунд говорит Windows', async () => {
  vi.useFakeTimers()
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { speaker } = setup({ ask: () => new Promise(() => {}) })
  const said = speaker.say('Привет', 'ru', { voice: 1, mood: 'neutral' })
  await vi.advanceTimersByTimeAsync(20_000)
  expect(await said).toBeNull()
  quiet.mockRestore()
  vi.useRealTimers()
})
