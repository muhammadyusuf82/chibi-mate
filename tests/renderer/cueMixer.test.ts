import { CueMixer } from '../../src/renderer/companion/cueMixer'

test('жест играет своё время и уступает основной позе', () => {
  const m = new CueMixer(); m.setBase('sit')
  m.play('wave', 0)
  expect(m.current(1000)).toBe('wave')
  expect(m.current(10_000)).toBe('sit')
})
test('думает, пока не ответит; потом говорит, пока звучит голос', () => {
  const m = new CueMixer(); m.setBase('idle')
  m.play('think', 0)
  expect(m.current(60_000)).toBe('think')
  m.play('talk', 60_000); m.setTalking(true)
  expect(m.current(90_000)).toBe('talk')
  m.setTalking(false)
  expect(m.current(90_001)).toBe('idle')
})
test('танец не прерывается репликой', () => {
  const m = new CueMixer(); m.setBase('idle')
  m.play('dance', 0); m.setTalking(true)
  expect(m.current(3000)).toBe('dance')
  m.setTalking(false)
  expect(m.current(3000)).toBe('dance')
})
test('в руках и в падении — только это', () => {
  const m = new CueMixer(); m.setBase('held')
  m.play('dance', 0); m.setTalking(true)
  expect(m.current(100)).toBe('held')
})
test('слушает, пока держат кнопку, и прекращает мечтать', () => {
  const m = new CueMixer(); m.setBase('idle')
  m.play('think', 0); m.play('listen', 100)
  expect(m.current(20_000)).toBe('listen')
  m.stop()
  expect(m.current(20_001)).toBe('idle')
})
test('ответ получен: больше не слушает и не думает, но жест доигрывает', () => {
  const m = new CueMixer()
  m.play('listen', 0); m.settle()
  expect(m.current(1)).toBe('idle')
  m.play('hurt', 0); m.settle()
  expect(m.current(1)).toBe('hurt')
})
