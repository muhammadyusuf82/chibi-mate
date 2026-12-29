import { Timers } from '../../src/main/timers'

function setup() {
  let t = 0
  const done = vi.fn()
  const timers = new Timers(done, () => t)
  return { timers, done, at: (ms: number) => { t = ms; timers.check() } }
}
test('срабатывает вовремя и один раз', () => {
  const s = setup()
  s.timers.start(60_000)
  s.at(59_999); expect(s.done).not.toHaveBeenCalled()
  s.at(60_000); s.at(61_000)
  expect(s.done.mock.calls).toEqual([[false]])
})
test('после сна компьютера срабатывает один раз с пометкой', () => {
  const s = setup()
  s.timers.start(60_000)
  s.at(3_600_000); s.at(3_600_000)
  expect(s.done.mock.calls).toEqual([[true]])
})
test('отмена', () => {
  const s = setup()
  s.timers.start(1000); s.timers.start(2000)
  expect(s.timers.cancelAll()).toBe(2)
  expect(s.timers.cancelAll()).toBe(0)
  s.at(5000)
  expect(s.done).not.toHaveBeenCalled()
})
