import { REPLIES, reply } from '../../src/core/replies'

test('у каждой реплики есть три варианта на язык и настроение', () => {
  for (const [key, langs] of Object.entries(REPLIES))
    for (const [lang, tones] of Object.entries(langs))
      for (const [tone, variants] of Object.entries(tones))
        expect(new Set(variants).size, `${key}/${lang}/${tone}`).toBeGreaterThanOrEqual(3)
})
test('подставляет значения и не оставляет скобок', () => {
  for (const key of Object.keys(REPLIES) as (keyof typeof REPLIES)[])
    for (const lang of ['ru', 'en'] as const)
      for (const level of ['joyful', 'neutral', 'offended'] as const)
        for (const r of [0, 0.5, 0.999])
          expect(reply(key, lang, level, () => r, { time: '14:05', date: '1', duration: '5', name: 'X', model: 'Opus', models: 'A, B', others: 'C', provider: 'GPT', count: '2', result: '4', what: 'x' })).not.toMatch(/[{}]|undefined/)
})
