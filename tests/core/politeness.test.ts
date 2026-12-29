import { isOnlySocial, readPoliteness, stripSocial, type PolitenessSignal } from '../../src/core/politeness'
import { detectLang, tokenize } from '../../src/core/text'

const cases: [string, PolitenessSignal[]][] = [
  ['Поставь таймер, пожалуйста', ['please']],
  ['Спасибо большое, ты молодец', ['thanks', 'praise']],
  ['Извини, я был не прав', ['apology']],
  ['Thank you, could you please help', ['thanks', 'please']],
  ['Ты дурак', ['insult']], ['you are stupid', ['insult']], ["you're so dumb", ['insult']], ['заткнись', ['insult']],
  ['Ты дурак, затыкнись.', ['insult']],
  ['Открой браузер, идиот', ['insult']], ['Дурак!', ['insult']], ['shut up', ['insult']],
  ['Да блин, опять эта хрень сломалась', ['swear']], ['what the fuck is this', ['swear']],
  // ordinary phrases that must never offend
  ['Ты не дурак', []], ['you are not stupid', []], ["you aren't stupid", []],
  ['Моя страховка от дурака', []], ['Не употреблять после еды', []],
  ['Команда для мандарина', []], ['assist the class', []], ['Scunthorpe', []],
  ['Херсон и херувимы', []], ['лечение трахеита', []], ['хулиган на улице', []], ['сук дерева', []],
  ['ты думаешь он идиот', []], ['как тебе этот тупой фильм', []], ['что значит слово дурак', []],
  ['У меня отвалился интернет', []], ['почему отвалилась мышка', []], ['я завалил экзамен', []], ['меня завалили работой', []],
  ['чем заткнуть щель', []], ['хулиганит сосед', []], ['что делать с хулиганами', []], ['Хулио Иглесиас', []],
  ['take out your trash', []], ['is your trash full', []], ['я не говорю, что ты дурак', []], ["I don't think you are stupid", []],
  ['отвали', ['insult']], ['ты мудак', ['insult']], ['you bitch', ['insult']], ['хули ты молчишь', ['swear']],
  // rough, but not an insult
  ['you are fucking awesome', ['swear']], ['ты охуенный', ['swear']], ['ты охуенно танцуешь', ['swear']],
  ['Который час', []], ['', []]
]

test.each(cases)('%s', (text, want) => expect(readPoliteness(text)).toEqual(new Set(want)))

test('слова: регистр, ё, пунктуация, апостроф', () =>
  expect(tokenize("Ёлка, 5 минут! Isn't")).toEqual(['елка', '5', 'минут', 'isnt']))

test.each([['Привет, Mate', 'ru'], ['open Телеграм now please', 'en'], ['открой chrome', 'ru'], ['5', 'ru']] as const)(
  'язык: %s', (s, l) => expect(detectLang(s)).toBe(l))

test('вежливые слова и паразиты убираются, смысл остаётся', () =>
  expect(stripSocial(tokenize('Ну, скажи пожалуйста, почему небо голубое?'))).toEqual(['почему', 'небо', 'голубое']))

test.each([['ты дурак', true], ['спасибо большое, ты молодец', true], ['спасибо, который час', false], ['почему ты дурак', false]] as const)(
  'только отношение, без просьбы: %s', (s, want) => expect(isOnlySocial(s)).toBe(want))
