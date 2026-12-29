import { MODELS, modelAfterKey, modelsOf, PROVIDERS, providerOf } from '../../src/shared/models'

test('у каждого AI есть модели, у каждой модели своё имя', () => {
  for (const p of PROVIDERS) expect(modelsOf(p).length).toBeGreaterThan(0)
  expect(new Set(MODELS.map(m => m.name)).size).toBe(MODELS.length)
  expect(providerOf('gpt-6.2-sol')).toBe('openai')
})
test('первый ключ сразу включает свой AI, если у текущего ключа нет', () => {
  expect(modelAfterKey('claude-haiku-5-5', 'openai', false)).toBe('gpt-6-luna')
  expect(modelAfterKey('claude-haiku-5-5', 'openai', true)).toBe('claude-haiku-5-5')
  expect(modelAfterKey('gpt-6.3-astra', 'openai', false)).toBe('gpt-6.3-astra')
})
