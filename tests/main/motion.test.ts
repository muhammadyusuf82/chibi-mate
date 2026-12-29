import { rescue, stepMotion, type Motion, slide } from '../../src/main/motion'

const A = { x: 0, y: 0, width: 1920, height: 1040 }, S = { width: 320, height: 360 }
const base: Motion = { mode: 'stand', x: 100, y: 680, vy: 0, targetX: null }

test('идёт 60 px/с и останавливается у цели', () => {
  expect(stepMotion({ ...base, mode: 'walk', targetX: 400 }, A, S, 1000).x).toBe(160)
  expect(stepMotion({ ...base, mode: 'walk', targetX: 110 }, A, S, 1000)).toMatchObject({ x: 110, mode: 'stand', targetX: null })
  expect(stepMotion({ ...base, mode: 'walk', targetX: 50 }, A, S, 500).x).toBe(70)
})
test('не уходит за край экрана', () =>
  expect(stepMotion({ ...base, x: 1590, mode: 'walk', targetX: 5000 }, A, S, 1000)).toMatchObject({ x: 1600, mode: 'stand' }))
test('падает и встаёт на панель задач', () => {
  let m: Motion = { ...base, mode: 'fall', y: 0 }
  const seen = new Set<number>()
  for (let i = 0; i < 300; i++) { m = stepMotion(m, A, S, 16); seen.add(m.y) }
  expect(seen.size).toBeGreaterThan(10)
  expect(m).toMatchObject({ mode: 'stand', y: 680, vy: 0 })
})
test('пока держат, не двигается', () => {
  const held: Motion = { ...base, mode: 'held', y: 100 }
  expect(stepMotion(held, A, S, 1000)).toEqual(held)
})
test('монитор пропал: возвращается на видимый', () =>
  expect(rescue({ ...base, x: 2500, y: 300 }, [A], S)).toMatchObject({ x: 1600, mode: 'fall' }))
test('на видимом мониторе остаётся на месте', () => {
  const B = { x: 1920, y: -200, width: 2560, height: 1400 }
  const m = { ...base, x: 2500, y: 840 }
  expect(rescue(m, [A, B], S)).toEqual(m)
})
test('панель задач выросла: встаёт выше', () =>
  expect(stepMotion(base, { ...A, height: 1000 }, S, 16).y).toBe(640))
test('панель задач уменьшилась: опускается', () => {
  let m = base
  for (let i = 0; i < 100; i++) m = stepMotion(m, { ...A, height: 1080 }, S, 16)
  expect(m).toMatchObject({ mode: 'stand', y: 720 })
})

test('в 2D тянется только вдоль нижнего края и не уходит за экран', () => {
  const area = { x: 100, y: 0, width: 1000, height: 800 }, size = { width: 320, height: 360 }
  expect(slide(500, area, size)).toMatchObject({ mode: 'held', x: 500, y: 440, vy: 0, targetX: null })
  expect([slide(-50, area, size).x, slide(5000, area, size).x]).toEqual([100, 780])
})
