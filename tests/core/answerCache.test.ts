import { AnswerCache, isCacheable } from '../../src/core/answerCache'

test('совпадает без вежливости и пунктуации', () => {
  const c = new AnswerCache()
  c.put('Почему небо голубое?', 'Рассеяние', 0)
  expect(c.get('скажи пожалуйста, почему небо голубое', 1)).toBe('Рассеяние')
})
test('порядок и смысл важны', () => {
  const c = new AnswerCache()
  c.put('кто победил Рим', 'X', 0)
  expect(c.get('кого победил Рим', 1)).toBeNull()
  expect(c.get('Рим победил кто', 1)).toBeNull()
})
test('живёт 7 дней, не больше 500, старые вытесняются первыми', () => {
  const c = new AnswerCache()
  c.put('что такое атом', 'A', 0)
  expect(c.get('что такое атом', 7 * 86_400_000 + 1)).toBeNull()
  for (let i = 0; i < 501; i++) c.put(`что такое ${i}`, 'x', i)
  expect(c.toJSON()).toHaveLength(500)
  expect(c.get('что такое 0', 500)).toBeNull()
  expect(c.get('что такое 500', 500)).toBe('x')
})
test('восстанавливается из файла', () => {
  const c = new AnswerCache()
  c.put('что такое атом', 'A', 0)
  expect(new AnswerCache(c.toJSON()).get('что такое атом', 1)).toBe('A')
})
test.each(['какая сегодня погода', 'курс доллара', 'latest news', 'а почему?', 'расскажи подробнее', 'что значит слово спасибо', 'почему люди говорят пожалуйста', 'кто такой он'])(
  'не кешируем: %s', q => expect(isCacheable(q)).toBe(false))
test.each(['почему небо голубое', 'what is an atom', 'столица Франции'])('кешируем: %s', q => expect(isCacheable(q)).toBe(true))

test.each([['Чем питается осёл?', 'Чем питается баран?'], ['сколько лет живёт свинья', 'сколько лет живёт козёл'], ['что такое тормоз', 'что такое урод']])(
  'разные вопросы не путаются: %s / %s', (a, b) => {
    const c = new AnswerCache()
    c.put(a, 'первый', 0)
    expect(c.get(a, 1)).toBe('первый')
    expect(c.get(b, 1)).toBeNull()
  })
