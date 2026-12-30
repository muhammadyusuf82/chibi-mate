import { matchIntent, type Intent } from '../../src/core/intents'

const gpt = { kind: 'switchProvider', provider: 'openai' } as const
const opus = { kind: 'switchModel', model: 'claude-opus-5-6' } as const
test.each([
  'switch to GPT', 'change model to GPT', 'change the model to GPT', 'I want you to change the model to GPT', 'I want to use GPT', 'change model on GPT', 'change model to JPT',
  'change modal to GPT', 'change model to G P T', 'Change model to G.P.T.', "let's use GPT", 'use GPT instead', 'change it to GPT', 'go to GPT', 'move to GPT model', 'switch over to GPT now',
  'switch from Gemini to GPT', 'can you change your AI model to chat GPT please', "I'd like you to switch to GPT", 'make it GPT', 'set GPT as your model',
  'я хочу чтобы ты переключился на GPT', 'давай на GPT', 'хочу GPT', 'поставь модель GPT', 'а теперь переключись на GPT', 'давай переключимся на джипити', 'выбери чат GPT', 'переключи с клода на GPT', 'можно переключиться на GPT', 'Поменяй, пожалуйста, модель на чат джипити'
])('на GPT: %s', s => expect(matchIntent(s)).toEqual(gpt))
test.each(['сделай модель опус', 'change to opus', 'I want opus', 'I want to change the model to Opus', 'давай опус', 'think with opus', 'думай на опусе'])('на Opus: %s', s => expect(matchIntent(s)).toEqual(opus))
test.each(['не переключайся на GPT', 'what is GPT', 'is GPT better than Claude', 'чем GPT лучше Claude', 'расскажи про GPT', 'I want to learn GPT', 'хочу написать GPT письмо', 'who made GPT', 'dont switch to GPT', 'make a poem about GPT'])(
  'вопрос, а не команда: %s', s => expect(matchIntent(s)).toBeNull())

test.each<[string, string]>([
  ['open YouTube and put Rihanna Diamonds', 'rihanna diamonds'], ['Open you tube and put "Rihanna Diamond".', 'rihanna diamond'], ['открой ютуб и включи Rihanna Diamonds', 'rihanna diamonds'],
  ['play Rihanna Diamonds on YouTube', 'rihanna diamonds'], ['включи на ютубе Кино группа крови', 'кино группа крови'], ['поставь песню группа крови', 'группа крови'],
  ['найди на ютубе видео про котов', 'видео про котов'], ['play the song Diamonds by Rihanna', 'diamonds by rihanna'], ['play Justin Bieber Sorry', 'justin bieber sorry'], ['can you play some jazz', 'jazz'],
  ['I want you to open YouTube and play lofi hip hop please', 'lofi hip hop'], ['зайди на ютуб и поставь мне Imagine Dragons', 'imagine dragons'], ['открой ютуб, найди обзор GTA 6', 'обзор gta 6']
])('видео: %s', (s, query) => expect(matchIntent(s)).toEqual({ kind: 'play', query }))
test.each(['play chess with me', 'play with me', 'play a game', 'включи свет', 'поставь чайник'])('не видео: %s', s => expect(matchIntent(s)?.kind).not.toBe('play'))

test.each<[string, Intent]>([
  ['open YouTube', { kind: 'openApp', name: 'youtube' }], ['зайди на ютуб', { kind: 'openApp', name: 'youtube' }], ['go to wikipedia', { kind: 'openApp', name: 'wikipedia' }],
  ['открой сайт github.com', { kind: 'openApp', name: 'github com' }], ['открой приложение телеграм', { kind: 'openApp', name: 'телеграм' }], ['launch the Spotify app', { kind: 'openApp', name: 'spotify' }],
  ['I want you to open calculator', { kind: 'openApp', name: 'calculator' }],
  ['google the rating of GTA 6', { kind: 'search', query: 'the rating of gta 6' }], ['загугли рейтинг GTA 6', { kind: 'search', query: 'рейтинг gta 6' }], ['найди в интернете погоду в Ташкенте', { kind: 'search', query: 'погоду в ташкенте' }],
  ['search the internet for best laptops', { kind: 'search', query: 'best laptops' }],
  ['громче', { kind: 'media', act: 'up' }], ['сделай потише', { kind: 'media', act: 'down' }], ['turn the volume up', { kind: 'media', act: 'up' }], ['turn it down please', { kind: 'media', act: 'down' }],
  ['выключи звук', { kind: 'media', act: 'mute' }], ['mute', { kind: 'media', act: 'mute' }], ['громкость на 30', { kind: 'media', act: 30 }], ['set the volume to fifty percent', { kind: 'media', act: 50 }], ['поставь громкость на двадцать процентов', { kind: 'media', act: 20 }],
  ['пауза', { kind: 'media', act: 'pause' }], ['pause the music', { kind: 'media', act: 'pause' }], ['останови музыку', { kind: 'media', act: 'pause' }], ['следующая песня', { kind: 'media', act: 'next' }], ['next song please', { kind: 'media', act: 'next' }], ['предыдущий трек', { kind: 'media', act: 'previous' }],
  ['сверни все окна', { kind: 'system', act: 'desktop' }], ['show the desktop', { kind: 'system', act: 'desktop' }], ['заблокируй компьютер', { kind: 'system', act: 'lock' }], ['lock my computer', { kind: 'system', act: 'lock' }],
  ['сделай скриншот', { kind: 'system', act: 'screenshot' }], ['take a screenshot please', { kind: 'system', act: 'screenshot' }],
  ['what is the time', { kind: 'time' }], ['can you tell me what time it is', { kind: 'time' }], ['а сколько сейчас времени', { kind: 'time' }],
  ['I need a timer for five minutes', { kind: 'timer', ms: 300_000 }], ['мне нужен таймер на 5 минут', { kind: 'timer', ms: 300_000 }], ['set a 5 minute timer', { kind: 'timer', ms: 300_000 }]
])('%s', (s, want) => expect(matchIntent(s)).toEqual(want))

test('пример считается', () => expect(matchIntent('Мейт, сколько будет 25 умножить на 4?', ['мейт'])).toMatchObject({ kind: 'calc', value: 100 }))
test.each(['I want to sleep', 'я хочу спать', 'what is the rating of GTA 6', 'какой рейтинг у GTA 6', 'громкость звука измеряется в чем', 'who plays Batman', 'открой мне тайну пирамид и расскажи все подробно', 'set the volume of a sphere with radius 3'])(
  'остаётся для AI: %s', s => expect(matchIntent(s)).toBeNull())
