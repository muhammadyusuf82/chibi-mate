import { Talk } from '../../src/renderer/companion/talk'
import type { CompanionEvent } from '../../src/shared/bridge'

function setup() {
  const log: string[] = []
  let shown: string | null = null
  const voice = {
    talking: false,
    speak: (t: string, _lang?: string, laugh?: boolean) => { log.push(`speak:${t}${laugh ? ' :)' : ''}`); voice.talking = true },
    feed: (d: string) => { log.push(`feed:${d}`); voice.talking = true },
    finish: () => { log.push('finish') }, drop: () => { log.push('drop') },
    stop: () => { log.push('stop'); voice.talking = false }
  }
  const mixer = { play: (c: string) => { log.push(`play:${c}`) }, settle: () => {}, react: () => {}, stop: () => { log.push('still') } }
  const talk = new Talk(voice, mixer, t => { shown = t })
  const on = (e: CompanionEvent, now = 0) => talk.handle(e, now)
  return { talk, voice, log, on, shown: () => shown }
}
const text = (delta: string): CompanionEvent => ({ type: 'text', delta })
const done = (t: string, source: 'local' | 'ai' = 'ai'): CompanionEvent => ({ type: 'done', text: t, lang: 'ru', source })
const bell: CompanionEvent = { type: 'announce', text: 'Время вышло!', lang: 'ru' }

test('таймер посреди ответа слышен и виден, ответ не теряется', () => {
  const s = setup()
  s.on(text('Небо ')); s.log.length = 0
  s.on(bell); s.on(text('синее.'))
  expect(s.log).not.toContain('stop')
  expect(s.log).toContain('speak:Время вышло!')
  expect(s.shown()).toBe('Время вышло! Небо синее.')
  s.on(done('Небо синее.'))
  expect(s.shown()).toBe('Время вышло! Небо синее.')
})
test('таймер, пока думает: начало ответа его не обрывает', () => {
  const s = setup()
  s.on(bell); s.log.length = 0
  s.on(text('Небо')); s.on(done('Небо'))
  expect(s.log).not.toContain('stop')
  const local = setup()
  local.on(bell); local.log.length = 0
  local.on(done('14:05', 'local'))
  expect(local.log).not.toContain('stop')
})
test('таймер во время записи ждёт, пока отпустят кнопку', () => {
  const s = setup()
  s.talk.startRecording(); s.on({ type: 'listening' }); s.log.length = 0
  s.on(bell)
  expect(s.log).toEqual([])
  s.talk.stopRecording(0)
  expect(s.log).toContain('speak:Время вышло!')
})
test('события прошлого ответа после нового нажатия не просачиваются', () => {
  const s = setup()
  s.on(text('Старый '))
  s.talk.startRecording()
  s.on(text('хвост')); s.on(done('Старый хвост'))
  expect(s.shown()).toBeNull()
  s.on({ type: 'listening' })
  s.talk.stopRecording(0)
  s.on(text('Новый'))
  expect(s.shown()).toBe('Новый')
  expect(s.log).not.toContain('feed:хвост')
})
test('скрыли: замолчал, облачко и поза сброшены', () => {
  const s = setup()
  s.on(text('Небо '))
  s.on({ type: 'stop' })
  expect(s.shown()).toBeNull()
  expect(s.log.slice(-2).sort()).toEqual(['still', 'stop'])
  s.on(text('Новый'))
  expect(s.shown()).toBe('Новый')
})
test('облачко исчезает по времени, но не раньше голоса', () => {
  const s = setup()
  s.on(done('Привет', 'local'), 1000)
  s.talk.tick(4900); expect(s.shown()).toBe('Привет')
  s.talk.tick(5100); expect(s.shown()).toBe('Привет')
  s.voice.talking = false
  s.talk.tick(5200); expect(s.shown()).toBeNull()
})
test('тихий режим молчит', () => {
  const s = setup()
  s.on({ type: 'prefs', quiet: true, micDeviceId: null })
  s.on(bell); s.on(text('а')); s.on(done('а')); s.on(done('б', 'local'))
  expect(s.log.filter(l => /speak|feed|finish/.test(l))).toEqual([])
})
test('обрыв связи посреди ответа: недосказанное забыто', () => {
  const s = setup()
  s.on(text('Небо си')); s.log.length = 0
  s.on(done('Интернет пропал', 'local'))
  expect(s.log).toEqual(['stop', 'speak:Интернет пропал'])
  expect(s.shown()).toBe('Интернет пропал')
})
test('после шутки смеётся, после остального нет', () => {
  const s = setup()
  s.on({ type: 'done', text: 'Шутка', lang: 'ru', source: 'local', key: 'joke' })
  s.on({ type: 'done', text: 'Привет', lang: 'ru', source: 'local', key: 'greet' })
  expect(s.log.filter(l => l.startsWith('speak'))).toEqual(['speak:Шутка :)', 'speak:Привет'])
})
