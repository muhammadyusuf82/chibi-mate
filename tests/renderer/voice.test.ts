import { Voice } from '../../src/renderer/companion/voice'
import type { Clip } from '../../src/shared/bridge'

class Utterance {
  voice: unknown; lang = ''; pitch = 1; rate = 1
  onstart?: () => void; onend?: () => void; onerror?: () => void
  constructor(public text: string) {}
}
let native: Utterance[]
beforeEach(() => {
  native = []
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ name: 'Microsoft Pavel', lang: 'ru-RU' }, { name: 'Microsoft Irina', lang: 'ru-RU' }, { name: 'Microsoft Zira', lang: 'en-US' }],
    speak: (u: Utterance) => native.push(u),
    cancel: () => { for (const u of native) u.onerror?.() }
  })
})
afterEach(() => { vi.unstubAllGlobals() })

const later = () => new Promise(r => setTimeout(r))
function setup(clip: (text: string) => Promise<Clip | null> = async text => ({ pcm: new Float32Array(text.length), rate: 44_100 })) {
  const talking: boolean[] = [], asked: string[] = []
  const played: { length: number; end: () => void; stopped: boolean }[] = []
  const v = new Voice(on => talking.push(on), (text, _lang, laugh) => { asked.push(text + (laugh ? ' :)' : '')); return clip(text) }, (c, end) => {
    const p = { length: c.pcm.length, end, stopped: false }
    played.push(p)
    return () => { p.stopped = true }
  })
  return { v, talking, asked, played }
}

test('говорит по предложениям, пока ответ ещё идёт, по порядку', async () => {
  const { v, asked, played } = setup()
  v.feed('Привет. Как'); v.feed(' дела? Нор'); v.feed('м'); v.finish()
  await later()
  expect(asked).toEqual(['Привет.', 'Как дела?']) // the second is prepared while the first is heard, the third can wait
  expect(played).toHaveLength(1)
  played[0]!.end(); await later()
  expect(asked).toEqual(['Привет.', 'Как дела?', 'Норм'])
  expect(played.map(p => p.length)).toEqual([7, 9])
})
test('медленная первая фраза не пропускает вперёд вторую', async () => {
  let ready!: (c: Clip) => void
  const { v, played } = setup(t => (t === 'Раз' ? new Promise(r => { ready = r }) : Promise.resolve({ pcm: new Float32Array(100), rate: 1 })))
  v.speak('Раз', 'ru'); v.speak('Два', 'ru')
  await later()
  expect(played).toHaveLength(0)
  expect(v.talking).toBe(true)
  ready({ pcm: new Float32Array(3), rate: 1 }); await later()
  expect(played.map(p => p.length)).toEqual([3])
})
test('говорит с начала первой до конца последней фразы', async () => {
  const { v, talking, played } = setup()
  v.speak('Раз', 'ru'); v.speak('Два', 'ru')
  expect(talking).toEqual([])
  await later(); played[0]!.end(); await later()
  expect(talking.at(-1)).toBe(true)
  played[1]!.end()
  expect(talking.at(-1)).toBe(false)
  expect(v.talking).toBe(false)
})
test('stop замолкает сразу, поздние события не мешают следующей фразе', async () => {
  let ready!: (c: Clip) => void
  const { v, talking, played } = setup(t => (t === 'Долго' ? new Promise(r => { ready = r }) : Promise.resolve({ pcm: new Float32Array(t.length), rate: 1 })))
  v.speak('Старое', 'ru'); await later()
  v.speak('Долго', 'ru'); await later()
  v.stop()
  expect(played[0]!.stopped).toBe(true)
  expect(talking.at(-1)).toBe(false)
  v.speak('Новое', 'ru'); await later()
  ready({ pcm: new Float32Array(1), rate: 1 }); played[0]!.end(); await later()
  expect(played.map(p => p.length)).toEqual([6, 5])
  expect(talking.at(-1)).toBe(true)
})
test('после шутки просит смех', async () => {
  const { v, asked } = setup()
  v.speak('Шутка', 'ru', true)
  expect(asked).toEqual(['Шутка :)'])
})
test('нового голоса нет: говорит Windows, голос по языку, высота 1,5', async () => {
  const { v, talking } = setup(async () => null)
  v.speak('Привет', 'ru'); v.speak('Hello', 'en')
  await later()
  expect(native.map(u => u.text)).toEqual(['Привет'])
  native[0]!.onstart!()
  expect(talking).toEqual([true])
  native[0]!.onend!(); await later()
  expect(native.map(u => (u.voice as any).name)).toEqual(['Microsoft Irina', 'Microsoft Zira'])
  expect(native[0]!.pitch).toBe(1.5)
  v.stop()
  expect(talking.at(-1)).toBe(false)
})
test('запрос сорвался: говорит Windows', async () => {
  const { v } = setup(async () => { throw new Error('ipc') })
  v.speak('Привет', 'ru'); await later()
  expect(native).toHaveLength(1)
})
test('нет никакого голоса: молчит и не зависает', async () => {
  const { v, talking } = setup(async () => null)
  vi.stubGlobal('speechSynthesis', { getVoices: () => [], speak: () => { throw new Error('must not speak') }, cancel() {} })
  v.speak('Привет', 'ru'); await later()
  expect(talking).not.toContain(true)
  expect(v.talking).toBe(false)
})
