import { takeSentences } from '../../src/renderer/companion/sentences'

test.each([
  ['Привет! Как де', ['Привет!'], 'Как де'],
  ['Это 3.5 метра', [], 'Это 3.5 метра'],
  ['Раз. Два? Три… Чет', ['Раз.', 'Два?', 'Три…'], 'Чет'],
  ['Конец.', [], 'Конец.'],
  ['', [], '']
])('%s', (text, sentences, rest) => expect(takeSentences(text)).toEqual({ sentences, rest }))
