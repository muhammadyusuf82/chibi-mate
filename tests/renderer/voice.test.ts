import { Voice } from '../../src/renderer/companion/voice'

class Utterance {
  voice: unknown; lang = ''; pitch = 1; rate = 1
  onstart?: () => void; onend?: () => void; onerror?: () => void
  constructor(public text: string) {}
}
let queue: Utterance[]
beforeEach(() => {
  queue = []
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ name: 'Microsoft Pavel', lang: 'ru-RU' }, { name: 'Microsoft Irina', lang: 'ru-RU' }, { name: 'Microsoft Zira', lang: 'en-US' }],
    speak: (u: Utterance) => queue.push(u),
    cancel: () => { const old = queue; queue = []; for (const u of old) u.onerror?.() }
  })
})
afterEach(() => { vi.unstubAllGlobals() })
const setup = () => { const talking: boolean[] = []; return { v: new Voice(on => talking.push(on)), talking } }

test('говорит по предложениям, пока ответ ещё идёт', () => {
  const { v } = setup()
  v.feed('Привет. Как'); v.feed(' дела? Нор')
  expect(queue.map(u => u.text)).toEqual(['Привет.', 'Как дела?'])
  v.feed('м'); v.finish()
  expect(queue.map(u => u.text)).toEqual(['Привет.', 'Как дела?', 'Норм'])
})
test('голос по языку, высота 1,5', () => {
  const { v } = setup()
  v.speak('Привет', 'ru'); v.speak('Hello', 'en')
  expect(queue.map(u => (u.voice as any).name)).toEqual(['Microsoft Irina', 'Microsoft Zira'])
  expect(queue[0]!.pitch).toBe(1.5)
})
test('говорит с начала первой до конца последней фразы', () => {
  const { v, talking } = setup()
  v.speak('Раз', 'ru'); v.speak('Два', 'ru')
  queue[0]!.onstart!(); queue[0]!.onend!(); queue[1]!.onstart!()
  expect(talking.at(-1)).toBe(true)
  queue[1]!.onend!()
  expect(talking.at(-1)).toBe(false)
})
test('stop замолкает сразу, поздние события не мешают следующей фразе', () => {
  const { v, talking } = setup()
  v.feed('Начало. Обрыв'); const old = queue[0]!; old.onstart!()
  v.stop()
  expect(talking.at(-1)).toBe(false)
  v.speak('Новое', 'ru'); queue[0]!.onstart!()
  old.onend!()
  expect(talking.at(-1)).toBe(true)
  v.finish()
  expect(queue.map(u => u.text)).toEqual(['Новое'])
})
test('нет голоса для языка: молчит', () => {
  const { v, talking } = setup()
  vi.stubGlobal('speechSynthesis', { getVoices: () => [], speak: () => { throw new Error('must not speak') }, cancel() {} })
  v.speak('Привет', 'ru')
  expect(talking).toEqual([])
})
