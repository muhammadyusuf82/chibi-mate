import { ModelProcess, type Child, type Reply } from '../../src/main/speech/modelProcess'

class FakeChild implements Child<Float32Array, string> {
  sent: { id: number; input: Float32Array }[] = []
  killed = false
  #message: (r: Reply<string>) => void = () => {}
  #exit: () => void = () => {}
  postMessage(m: { id: number; input: Float32Array }) { this.sent.push(m) }
  onMessage(cb: (r: Reply<string>) => void) { this.#message = cb }
  onExit(cb: () => void) { this.#exit = cb }
  kill() { this.killed = true; this.#exit() }
  say(r: Reply<string>) { this.#message(r) }
  crash() { this.#exit() }
}
const setup = () => {
  const children: FakeChild[] = []
  const r = new ModelProcess<Float32Array, string>(() => { const c = new FakeChild(); children.push(c); return c })
  return { r, children }
}
const pcm = new Float32Array(16)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

test('модель загружается один раз, ответы не путаются', async () => {
  const { r, children } = setup()
  r.warm()
  const a = r.ask(pcm), b = r.ask(pcm)
  expect(children).toHaveLength(1)
  const [first, second] = children[0]!.sent
  children[0]!.say({ id: second!.id, output: 'два' })
  children[0]!.say({ id: first!.id, output: 'раз' })
  expect(await Promise.all([a, b])).toEqual(['раз', 'два'])
})
test('ошибка распознавания доходит до вызвавшего', async () => {
  const { r, children } = setup()
  const a = r.ask(pcm)
  children[0]!.say({ id: children[0]!.sent[0]!.id, error: 'boom' })
  await expect(a).rejects.toThrow('boom')
})
test('процесс упал: ожидание не висит, следующая фраза запускает новый', async () => {
  const { r, children } = setup()
  const a = r.ask(pcm)
  children[0]!.crash()
  await expect(a).rejects.toThrow()
  void r.ask(pcm)
  expect(children).toHaveLength(2)
})
test('через 10 минут без речи память освобождается', () => {
  const { r, children } = setup()
  r.warm()
  vi.advanceTimersByTime(9 * 60_000)
  r.warm()
  vi.advanceTimersByTime(9 * 60_000)
  expect(children[0]!.killed).toBe(false)
  vi.advanceTimersByTime(60_000)
  expect(children[0]!.killed).toBe(true)
  r.warm()
  expect(children).toHaveLength(2)
})
test('dispose закрывает процесс', () => {
  const { r, children } = setup()
  r.warm()
  r.dispose()
  expect(children[0]!.killed).toBe(true)
})
