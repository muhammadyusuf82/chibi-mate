import { matchIntent } from '../../src/core/intents'
import { isOnlyCall, isOnlySocial } from '../../src/core/politeness'

test.each([
  ['Дань Хэн, который час?', 'time'], ['Который час, Анакса?', 'time'], ['Привет, Пом-Пом!', 'greet'], ['Привет, Дань Хэн, который час?', 'time'],
  ['Помпом, станцуй, пожалуйста', 'dance'], ['Спасибо, Дань Хэн!', 'thanks'], ['Dan Heng, what time is it?', 'time'], ['Hi, Mate!', 'greet']
])('обращение по имени не мешает команде: %s', (said, kind) => expect(matchIntent(said)).toMatchObject({ kind }))
test('одно имя: просто позвали', () => {
  for (const s of ['Дань Хэн!', 'Пом-Пом', 'Эй, Анакса', 'Mate?']) expect(isOnlyCall(s)).toBe(true)
})
test('вопрос про персонажа остаётся вопросом', () => {
  expect(matchIntent('Кто такой Дань Хэн?')).toBeNull()
  expect(isOnlyCall('Кто такой Дань Хэн?')).toBe(false)
  expect(isOnlySocial('Анакса дурак ты')).toBe(true)
})
