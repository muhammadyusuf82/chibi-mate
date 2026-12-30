/** Cuts a sheet of stickers into separate pictures without a background. Pure arithmetic on pixels, no browser needed. */

export interface Raw { width: number; height: number; data: Uint8ClampedArray }
export interface CutOptions {
  /** Cells of equal size instead of looking for the stickers. */
  grid?: { columns: number; rows: number }
  /** Pictures with a background of their own can keep it. */
  keepBackground?: boolean
}

const MAX_STICKERS = 40
const SOLID = 24 // alpha
/** How far a colour may be from the background and still be background, as a sum over the three channels. */
const TOLERANCE = 42

const pixel = (d: Uint8ClampedArray, i: number, c: number[]) =>
  Math.abs(d[i * 4]! - c[0]!) + Math.abs(d[i * 4 + 1]! - c[1]!) + Math.abs(d[i * 4 + 2]! - c[2]!)

export function cut(image: Raw, { grid, keepBackground }: CutOptions = {}): Raw[] {
  if (grid) return cells(image, grid).flatMap(cell => {
    const whole = keepBackground ? trim(cell) : trim(withoutBackground(cell).image)
    return whole ? [whole] : []
  })
  if (keepBackground) return [image]
  const { image: clean, cards } = withoutBackground(image)
  return group(clean, cards).map(g => g.image)
}

function cells(image: Raw, { columns, rows }: { columns: number; rows: number }): Raw[] {
  const out: Raw[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x0 = Math.round(c * image.width / columns), x1 = Math.round((c + 1) * image.width / columns)
    const y0 = Math.round(r * image.height / rows), y1 = Math.round((r + 1) * image.height / rows)
    out.push(crop(image, x0, y0, x1, y1))
  }
  return out
}

function crop(image: Raw, x0: number, y0: number, x1: number, y1: number): Raw {
  const width = Math.max(1, x1 - x0), height = Math.max(1, y1 - y0)
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const from = ((y + y0) * image.width + x0) * 4
    data.set(image.data.subarray(from, from + width * 4), y * width * 4)
  }
  return { width, height, data }
}

function trim(image: Raw): Raw | null {
  const { width: w, height: h, data } = image
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]! > SOLID) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1)
  }
  return x1 - x0 < 8 || y1 - y0 < 8 ? null : crop(image, x0, y0, x1, y1)
}

/** Visits everything of the wanted kind that touches the seeds. */
function flood(w: number, h: number, seeds: Iterable<number>, wanted: (i: number) => boolean, visit: (i: number) => void, seen = new Uint8Array(w * h)): void {
  const stack: number[] = []
  const push = (i: number) => { if (!seen[i] && wanted(i)) { seen[i] = 1; visit(i); stack.push(i) } }
  for (const i of seeds) push(i)
  while (stack.length) {
    const i = stack.pop()!, x = i % w
    if (x > 0) push(i - 1)
    if (x < w - 1) push(i + 1)
    if (i >= w) push(i - w)
    if (i < w * (h - 1)) push(i + w)
  }
}

interface Part { pixels: number[]; x0: number; y0: number; x1: number; y1: number }

/** Connected pieces of what is not background; diagonal neighbours count. */
function parts(w: number, h: number, solid: (i: number) => boolean): Part[] {
  const seen = new Uint8Array(w * h), out: Part[] = []
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !solid(start)) continue
    const p: Part = { pixels: [], x0: w, y0: h, x1: 0, y1: 0 }
    const stack = [start]
    seen[start] = 1
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w
      p.pixels.push(i)
      p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x + 1); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y + 1)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const q = i + dy * w + dx
        if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h || seen[q] || !solid(q)) continue
        seen[q] = 1
        stack.push(q)
      }
    }
    out.push(p)
  }
  return out
}

/** The most frequent colour, and which share of the pixels is close to it. */
function dominant(data: Uint8ClampedArray, at: number[]): { colour: number[]; share: number } {
  const bins = new Map<number, number[]>()
  for (const i of at) {
    const key = (data[i * 4]! >> 4) << 8 | (data[i * 4 + 1]! >> 4) << 4 | data[i * 4 + 2]! >> 4
    const bin = bins.get(key)
    if (bin) bin.push(i)
    else bins.set(key, [i])
  }
  const best = [...bins.values()].reduce((a, b) => (b.length > a.length ? b : a), [])
  if (best.length === 0) return { colour: [0, 0, 0], share: 0 }
  const colour = [0, 1, 2].map(k => best.reduce((s, i) => s + data[i * 4 + k]!, 0) / best.length)
  return { colour, share: at.filter(i => pixel(data, i, colour) < TOLERANCE).length / at.length }
}

function border(w: number, h: number): number[] {
  const out: number[] = []
  for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x)
  for (let y = 1; y < h - 1; y++) out.push(y * w, y * w + w - 1)
  return out
}

/**
 * The background is what the edge of the picture is made of.
 */
function withoutBackground(image: Raw): { image: Raw; cards: Part[] } {
  const { width: w, height: h } = image
  const data = new Uint8ClampedArray(image.data)
  const bg = new Uint8Array(w * h)
  let clear = 0
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3]! < SOLID) { bg[i] = 1; clear++ }
  if (clear > w * h * 0.03) return { image: { width: w, height: h, data }, cards: [] }

  const edge = border(w, h)
  const { colour, share } = dominant(data, edge)
  if (share < 0.3) return { image: { width: w, height: h, data }, cards: [] } // a photograph: nothing to go by
  // an even background is told apart strictly, so that a black outline survives on a dark one
  const near = edge.map(i => pixel(data, i, colour)).filter(d => d < TOLERANCE).sort((a, b) => a - b)
  const limit = Math.min(TOLERANCE, Math.max(12, near[Math.floor(near.length * 0.95)]! * 2 + 6))
  flood(w, h, edge, i => pixel(data, i, colour) < limit, i => { bg[i] = 1 })

  const cards = unframe(w, h, data, bg)
  soften(w, h, data, bg)
  return { image: { width: w, height: h, data }, cards }
}
/**
 * A sheet may show every sticker on a card with a frame. A frame is long thin straight lines of one colour, and a drawing has
 * hardly any of those. The lines go, and so does the paper inside them. Returns the cards.
 */
function unframe(w: number, h: number, data: Uint8ClampedArray, bg: Uint8Array): Part[] {
  const least = Math.max(20, Math.min(w, h) * 0.11)
  const colourAt = (i: number) => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!]
  const lines: { colour: number[]; on: number[] }[] = []
  const scan = (count: number, length: number, at: (line: number, k: number) => number, across: number, limit: number) => {
    for (let l = 0; l < count; l++) for (let k = 0; k < length;) {
      const start = at(l, k)
      if (bg[start]) { k++; continue }
      const colour = colourAt(start), on = [start]
      let end = k + 1
      while (end < length && !bg[at(l, end)] && pixel(data, at(l, end), colour) < 24) on.push(at(l, end++))
      if (on.length >= least) {
        const middle = on[on.length >> 1]!
        let thick = 1
        for (const step of [across, -across]) for (let i = middle + step, n = 0; n < limit && i >= 0 && i < w * h && !bg[i] && pixel(data, i, colour) < TOLERANCE; i += step, n++) thick++
        if (thick >= 2 && thick <= limit) lines.push({ colour, on })
      }
      k = end
    }
  }
  const thickest = Math.max(4, Math.min(w, h) * 0.06)
  scan(h, w, (y, x) => y * w + x, w, thickest)
  scan(w, h, (x, y) => y * w + x, 1, thickest)
  if (lines.length === 0) return []
  const like = (c: number[]) => lines.filter(l => l.colour.reduce((s, v, k) => s + Math.abs(v - c[k]!), 0) < TOLERANCE)
  const total = (ls: typeof lines) => ls.reduce((s, l) => s + l.on.length, 0)
  const frame = lines.map(l => like(l.colour)).reduce((a, b) => (total(b) > total(a) ? b : a))
  if (total(frame) < 6 * Math.min(w, h)) return []
  const { colour } = dominant(data, frame.flatMap(l => l.on))

  const before = Uint8Array.from(bg)
  const gone: number[] = []
  flood(w, h, frame.flatMap(l => l.on), i => !bg[i] && pixel(data, i, colour) < 46, i => { bg[i] = 1; gone.push(i) })
  // the blurred edge of the line
  const edge = (i: number, by: number) => [i - by, i + by, i - by * w, i + by * w].filter(q => q >= 0 && q < w * h && !bg[q])
  for (const i of gone) for (const q of [...edge(i, 1), ...edge(i, 2)]) if (pixel(data, q, colour) < 110 && data[q * 4]! > colour[0]! - 45) bg[q] = 1
  // the paper that was shut in: what lies right behind the lines
  const behind = gone.flatMap(i => [...edge(i, 3), ...edge(i, 5)])
  const paper = dominant(data, behind)
  if (paper.share > 0.4) flood(w, h, behind, i => !bg[i] && pixel(data, i, paper.colour) < 30, i => { bg[i] = 1 })
  for (const p of parts(w, h, i => !bg[i])) {
    const same = p.pixels.filter(i => pixel(data, i, colour) < 80).length
    if (p.pixels.length < 600 && same > p.pixels.length * 0.6) for (const i of p.pixels) bg[i] = 1
  }
  return parts(w, h, i => !before[i] || bg[i] !== before[i]).filter(p => p.x1 - p.x0 > least * 2 && p.y1 - p.y0 > least * 2)
}

/** The background becomes transparent, and the last pixels before it lose what they took from its colour. */
function soften(w: number, h: number, data: Uint8ClampedArray, bg: Uint8Array): void {
  const from = new Uint8ClampedArray(data)
  const strength = (i: number, c: number[]) => pixel(from, i, c)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (bg[i]) { data[i * 4 + 3] = 0; continue }
    let behind = -1
    for (let dy = -1; dy <= 1 && behind < 0; dy++) for (let dx = -1; dx <= 1; dx++) {
      const q = i + dy * w + dx
      if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && bg[q]) { behind = q; break }
    }
    if (behind < 0) continue
    const b = [from[behind * 4]!, from[behind * 4 + 1]!, from[behind * 4 + 2]!]
    // the pure colour of the drawing is a step or two further in
    let best = i, far = strength(i, b)
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const q = i + dy * w + dx
      if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h || bg[q]) continue
      const s = strength(q, b)
      if (s > far) { far = s; best = q }
    }
    if (best === i || far === 0) continue
    const f = [from[best * 4]!, from[best * 4 + 1]!, from[best * 4 + 2]!]
    let dot = 0, length = 0
    for (let k = 0; k < 3; k++) { dot += (from[i * 4 + k]! - b[k]!) * (f[k]! - b[k]!); length += (f[k]! - b[k]!) ** 2 }
    const alpha = Math.min(1, Math.max(0.08, dot / length))
    for (let k = 0; k < 3; k++) data[i * 4 + k] = b[k]! + (from[i * 4 + k]! - b[k]!) / alpha
    data[i * 4 + 3] = alpha * 255
  }
}

/** Big pieces are characters; a tear, a heart or a question mark belongs to the nearest one. */
function group(image: Raw, cards: Part[]): { image: Raw }[] {
  const { width: w, height: h, data } = image
  const all = parts(w, h, i => data[i * 4 + 3]! > SOLID)
  if (all.length === 0) return []
  const biggest = all.reduce((n, p) => Math.max(n, p.pixels.length), 0)
  const inCard = (p: Part) => {
    const x = (p.x0 + p.x1) / 2, y = (p.y0 + p.y1) / 2
    return cards.findIndex(c => x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1)
  }
  const mains = all.filter(p => p.pixels.length > biggest * 0.15 && p.pixels.length > 150)
  const groups = new Map<Part, Part[]>(mains.map(m => [m, [m]]))
  for (const p of all) {
    if (groups.has(p) || p.pixels.length < 10) continue
    if (cards.length && (p.x0 === 0 || p.y0 === 0 || p.x1 === w || p.y1 === h || p.pixels.length < 25)) continue // scraps of the sheet around the cards
    const candidates = mains.filter(m => inCard(m) === inCard(p))
    let best: Part | null = null, near = Infinity
    for (const m of candidates) {
      const dx = Math.max(0, m.x0 - p.x1, p.x0 - m.x1), dy = Math.max(0, m.y0 - p.y1, p.y0 - m.y1)
      const cx = (m.x0 + m.x1 - p.x0 - p.x1) / 2, cy = (m.y0 + m.y1 - p.y0 - p.y1) / 2
      const d = Math.hypot(dx, dy) + Math.hypot(cx, cy) * 0.1
      if (d < near && Math.hypot(dx, dy) < (m.y1 - m.y0) * 0.3) { near = d; best = m }
    }
    if (best) groups.get(best)!.push(p)
  }
  return inOrder([...groups.values()].map(ps => ({
    x0: Math.min(...ps.map(p => p.x0)), y0: Math.min(...ps.map(p => p.y0)), x1: Math.max(...ps.map(p => p.x1)), y1: Math.max(...ps.map(p => p.y1)), ps
  }))).slice(0, MAX_STICKERS).map(({ x0, y0, x1, y1, ps }) => {
    const width = x1 - x0, height = y1 - y0
    const out = new Uint8ClampedArray(width * height * 4)
    for (const p of ps) for (const i of p.pixels) {
      const x = i % w - x0, y = Math.floor(i / w) - y0
      out.set(data.subarray(i * 4, i * 4 + 4), (y * width + x) * 4)
    }
    return { image: { width, height, data: out } }
  })
}

/** Row by row, as one reads. */
function inOrder<T extends { x0: number; y0: number; y1: number }>(boxes: T[]): T[] {
  const middle = (b: T) => (b.y0 + b.y1) / 2
  const left = [...boxes].sort((a, b) => middle(a) - middle(b)), out: T[] = []
  while (left.length) {
    const first = left[0]!
    const row = left.filter(b => middle(b) < first.y1 && middle(b) - middle(first) < (first.y1 - first.y0) / 2)
    out.push(...row.sort((a, b) => a.x0 - b.x0))
    for (const b of row) left.splice(left.indexOf(b), 1)
  }
  return out
}

/** A click with the eraser: the patch of one colour under it disappears. Returns null when there is nothing to erase. */
export function erase(image: Raw, x: number, y: number): Raw | null {
  const { width: w, height: h } = image
  const start = Math.floor(y) * w + Math.floor(x)
  if (x < 0 || y < 0 || x >= w || y >= h || image.data[start * 4 + 3]! < SOLID) return null
  const data = new Uint8ClampedArray(image.data)
  const colour = [data[start * 4]!, data[start * 4 + 1]!, data[start * 4 + 2]!]
  flood(w, h, [start], i => image.data[i * 4 + 3]! > 0 && pixel(image.data, i, colour) < TOLERANCE, i => { data[i * 4 + 3] = 0 })
  return { width: w, height: h, data }
}

export const SIDE = 384

/** Where a picture goes on its square: all of one sheet in the same scale, feet at the bottom, head in the middle. */
export function layout(images: Raw[]): { x: number; y: number; width: number; height: number }[] {
  const scale = Math.min(...images.map(m => Math.min((SIDE - 2) / m.width, (SIDE - 2) / m.height)))
  return images.map(m => {
    const width = Math.round(m.width * scale), height = Math.round(m.height * scale)
    const xs: number[] = []
    for (let i = 0; i < m.width * Math.ceil(m.height / 3); i++) if (m.data[i * 4 + 3]! > 128) xs.push(i % m.width)
    const head = xs.length ? (xs.reduce((a, b) => Math.min(a, b)) + xs.reduce((a, b) => Math.max(a, b))) / 2 * scale : width / 2
    return { x: Math.round(Math.min(Math.max(SIDE / 2 - head, 0), SIDE - width)), y: SIDE - height, width, height }
  })
}
