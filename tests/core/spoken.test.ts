import { spoken } from '../../src/core/spoken'

test.each([
  ['Сейчас 14:05.', 'ru', 'Сейчас четырнадцать ноль пять.'],
  ['9:21', 'ru', 'девять двадцать один'],
  ['Уже 00:00!', 'ru', 'Уже ноль ноль-ноль!'],
  ["It's 14:05.", 'en', "It's fourteen oh five."],
  ['At 2:00 PM', 'en', 'At two PM'],
  ['It is 14:00.', 'en', 'It is fourteen hundred.'],
  ['It is 9:00.', 'en', "It is nine o'clock."],
  ['Счёт 3:75, запись 12:34:56, 25:10', 'ru', 'Счёт 3:75, запись 12:34:56, 25:10'],
  ['Скажи <laugh> это <b>громко</b>', 'ru', 'Скажи это громко'],
  ['5 < 6 и 7 > 3', 'ru', '5 < 6 и 7 > 3']
] as const)('%s → %s: %s', (text, lang, want) => expect(spoken(text, lang)).toBe(want))
