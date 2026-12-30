import { cut, erase, layout, SIDE, type Raw } from '../../src/renderer/settings/cutter'

type Colour = [number, number, number, number?]
function sheet(width: number, height: number, [r, g, b, a = 255]: Colour): Raw & { box: (x: number, y: number, w: number, h: number, c: Colour) => void; disc: (x: number, y: number, r: number, c: Colour) => void } {
  const data = new Uint8ClampedArray(width * height * 4)
  const put = (x: number, y: number, [r, g, b, a = 255]: Colour) => { if (x >= 0 && y >= 0 && x < width && y < height) data.set([r, g, b, a], (y * width + x) * 4) }
  for (let i = 0; i < width * height; i++) data.set([r, g, b, a], i * 4)
  return {
    width, height, data,
    box: (x, y, w, h, c) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) put(x + i, y + j, c) },
    disc: (x, y, r, c) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r) put(x + i, y + j, c) }
  }
}
const alpha = (m: Raw, x: number, y: number) => m.data[(y * m.width + x) * 4 + 3]
const RED: Colour = [200, 30, 40], BLUE: Colour = [40, 60, 200], WHITE: Colour = [250, 250, 250]

test.each([['белый', WHITE], ['тёмный', [23, 33, 43]], ['прозрачный', [0, 0, 0, 0]]] as [string, Colour][])('%s фон: шесть персонажей по порядку чтения, без фона', (_, bg) => {
  const s = sheet(300, 200, bg)
  for (let i = 0; i < 6; i++) s.disc(50 + (i % 3) * 100, 50 + Math.floor(i / 3) * 100, 20 + i, RED)
  const out = cut(s)
  expect(out.map(o => o.width)).toEqual([41, 43, 45, 47, 49, 51])
  expect(alpha(out[0]!, 0, 0)).toBe(0)
  expect(alpha(out[0]!, 20, 20)).toBe(255)
})
test('чёрный контур на тёмном фоне остаётся', () => {
  const s = sheet(120, 120, [23, 33, 43])
  s.disc(60, 60, 40, [12, 12, 16]); s.disc(60, 60, 34, RED)
  expect(cut(s)[0]!.width).toBe(81)
})
test('слеза и сердечко достаются ближайшему персонажу', () => {
  const s = sheet(300, 120, WHITE)
  s.disc(60, 60, 35, RED); s.disc(230, 60, 35, BLUE)
  s.disc(103, 40, 4, BLUE); s.disc(187, 40, 4, RED)
  const out = cut(s)
  expect(out).toHaveLength(2)
  expect(out[0]!.width).toBe(107 - 25 + 1)
  expect(out[1]!.width).toBe(265 - 183 + 1)
})
test('карточки в рамках: рамка и бумага внутри исчезают', () => {
  const s = sheet(420, 220, [244, 244, 246])
  for (const x of [10, 220]) { s.box(x, 10, 190, 200, [222, 205, 226]); s.box(x + 6, 16, 178, 188, [255, 255, 255]); s.disc(x + 95, 120, 55, RED) }
  const out = cut(s)
  expect(out).toHaveLength(2)
  for (const o of out) { expect(o.width).toBeLessThan(125); expect(alpha(o, 0, 0)).toBe(0) }
})
test('белая одежда внутри контура не вырезается, а ластик её стирает', () => {
  const s = sheet(120, 120, WHITE)
  s.disc(60, 60, 40, [20, 20, 20]); s.disc(60, 60, 25, WHITE)
  const [o] = cut(s)
  expect(alpha(o!, 40, 40)).toBe(255)
  const clean = erase(o!, 40, 40)!
  expect(alpha(clean, 40, 40)).toBe(0)
  expect(alpha(clean, 40, 8)).toBe(255)
  expect(erase(clean, 40, 40)).toBeNull()
  expect(erase(clean, -5, 900)).toBeNull()
})
test('по сетке: слитые вместе персонажи режутся, пустые клетки пропускаются', () => {
  const s = sheet(300, 100, WHITE)
  s.box(20, 40, 160, 20, RED); s.disc(50, 50, 30, RED); s.disc(150, 50, 30, BLUE)
  expect(cut(s)).toHaveLength(1)
  expect(cut(s, { grid: { columns: 3, rows: 1 } })).toHaveLength(2)
})
test('с фоном картинка остаётся целой; пустая картинка ничего не даёт', () => {
  const s = sheet(80, 60, WHITE)
  expect(cut(s)).toEqual([])
  expect(cut(s, { keepBackground: true })[0]).toMatchObject({ width: 80, height: 60 })
})
test('шумная картинка и один пиксель ничего не ломают', () => {
  const s = sheet(700, 700, WHITE)
  let n = 1
  for (let i = 0; i < s.data.length; i++) if (i % 4 < 3) { n = n * 16807 % 2147483647; s.data[i] = n & 255 }
  expect(cut(s).length).toBeLessThanOrEqual(40)
  expect(cut(sheet(1, 1, WHITE))).toEqual([])
})
test('на квадрате: один масштаб, ноги внизу, голова посередине', () => {
  const tall = sheet(100, 200, RED), small = sheet(50, 100, RED)
  const [a, b] = layout([tall, small])
  expect(a).toMatchObject({ height: SIDE - 2, y: 2 })
  expect(b!.height * 2).toBeCloseTo(a!.height, -1)
  expect(Math.abs(a!.x + a!.width / 2 - SIDE / 2)).toBeLessThanOrEqual(1)
  expect(b!.y + b!.height).toBe(SIDE)
})
