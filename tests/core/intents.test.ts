import { isWhim, matchIntent, type Intent } from '../../src/core/intents'

test.each<[string, Intent | null]>([
  ['Который час?', { kind: 'time' }], ['what time is it please', { kind: 'time' }],
  ['Thank you. What time is it?', { kind: 'time' }], ['сколько времени', { kind: 'time' }],
  ['какое сегодня число', { kind: 'date' }], ["what's the date today", { kind: 'date' }],
  ['Поставь таймер на пять минут', { kind: 'timer', ms: 300_000 }],
  ['Поставь таймер на 5 минут, пожалуйста.', { kind: 'timer', ms: 300_000 }],
  ['таймер на полтора часа', { kind: 'timer', ms: 5_400_000 }],
  ['таймер на полчаса', { kind: 'timer', ms: 1_800_000 }],
  ['таймер на минуту', { kind: 'timer', ms: 60_000 }],
  ['set a timer for 1 hour 20 minutes', { kind: 'timer', ms: 4_800_000 }],
  ['set a timer for half an hour', { kind: 'timer', ms: 1_800_000 }],
  ['таймер на двадцать пять секунд', { kind: 'timer', ms: 25_000 }],
  ['поставь таймер', { kind: 'timerNeedsDuration' }],
  ['Поставь таймер на 5 минут, пожа.', { kind: 'timer', ms: 300_000 }],
  ['поставь таймер на 10 минут, чтобы не забыть чай', { kind: 'timer', ms: 600_000 }],
  ['set a timer for 1 hour 20 minutes for the pie', { kind: 'timer', ms: 4_800_000 }],
  ['таймер на 0 минут', { kind: 'timerNeedsDuration' }],
  ['таймер на 30 часов', { kind: 'timerNeedsDuration' }],
  ['отмени таймер', { kind: 'cancelTimer' }],
  ['Открой калькулятор, пожалуйста', { kind: 'openApp', name: 'калькулятор' }],
  ['open visual studio code', { kind: 'openApp', name: 'visual studio code' }],
  ['можешь открыть телеграм', { kind: 'openApp', name: 'телеграм' }],
  ['Переключись на Опус, пожалуйста', { kind: 'switchModel', model: 'claude-opus-5-6' }],
  ['смени модель на хайку', { kind: 'switchModel', model: 'claude-haiku-5-5' }],
  ['switch to sonnet', { kind: 'switchModel', model: 'claude-sonnet-5-6' }],
  ['switch the model to Claude Opus 5.6', { kind: 'switchModel', model: 'claude-opus-5-6' }],
  ['смени модель', { kind: 'switchModel', model: null }], ['какая у тебя модель', { kind: 'whichModel' }],
  ['какая модель айфона лучше', null], ['переключись на английский', null],
  ['станцуй', { kind: 'dance' }], ['Станцуй для меня!', { kind: 'dance' }], ['расскажи шутку', { kind: 'joke' }],
  ['давай поболтаем', { kind: 'chat' }], ['привет', { kind: 'greet' }], ['как дела', { kind: 'howAreYou' }],
  ['Спасибо!', { kind: 'thanks' }], ['ты молодец', { kind: 'praise' }], ['извини', { kind: 'apology' }],
  ['Спасибо, который час', { kind: 'time' }],
  ['который час был в Токио, когда началась олимпиада', null],
  ['почему люди говорят спасибо', null], ['открой мне смысл этой книги своими словами', null],
  ['', null]
])('%s', (s, want) => expect(matchIntent(s)).toEqual(want))

test('отказаться можно только от прихотей', () => {
  expect((['dance', 'joke', 'chat'] as const).map(kind => isWhim({ kind }))).toEqual([true, true, true])
  expect(isWhim({ kind: 'timer', ms: 1 })).toBe(false)
  expect(isWhim({ kind: 'switchModel', model: null })).toBe(false)
})

test('вопрос о таймере остаётся вопросом', () => {
  expect(matchIntent('таймер на 5 минут как сделать на ардуино')).toBeNull()
  expect(matchIntent('поставь таймер на ютубе')).toBeNull()
})

test.each([
  ['поставь таймер на 1 час 30', 90], ['таймер на час тридцать', 90], ['set a timer for 1 hour 30', 90], ['таймер на 2 минуты 30', 2.5],
  ['таймер на 1,5 часа', 90], ['таймер на 1.5 минуты', 1.5], ['напомни через 10 минут выключить плиту', 10], ['remind me in 5 minutes to call mom', 5]
] as const)('длительность: %s', (s, minutes) => expect(matchIntent(s)).toEqual({ kind: 'timer', ms: minutes * 60_000 }))
test.each(['поставь таймер на 7 часов утра', 'таймер на 5-10 минут', 'поставь таймер на 5-10 минут', 'set a timer for 7 hours pm', 'поставь таймер на 5 минут 2 яйца'])(
  'неясное время переспрашивает: %s', s => expect(matchIntent(s)).toEqual({ kind: 'timerNeedsDuration' }))
test.each(['сколько сейчас время', 'сколько время'])('время: %s', s => expect(matchIntent(s)).toEqual({ kind: 'time' }))
test('номер версии не мешает сменить модель', () => expect(matchIntent('переключись на Haiku 5.5')).toEqual({ kind: 'switchModel', model: 'claude-haiku-5-5' }))
