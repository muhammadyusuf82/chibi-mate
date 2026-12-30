import type { ReplyKey } from '../../core/replies'
import type { Zone } from '../../shared/bridge'
import type { CharacterCue, MoodLevel } from '../../shared/types'
import type { Figure } from './figure'
import { pickSticker, type Sheet } from './stickers'

const SIZE_PX = 176
const FLOOR_PX = 4
const HEAD_SHARE = 0.6 // the hat and the face; petting works there
const FRAME_MS = 33
const POP_MS = 220
const ALPHA_GRID = 96

/** The flat character: a picture for each feeling, gently breathing. Needs no graphics card. */
export class StickerScene implements Figure {
  #canvas: HTMLCanvasElement
  #ctx: CanvasRenderingContext2D
  #sheet: Sheet
  #folder: string
  #images = new Map<string, ImageBitmap>()
  #alpha = new Map<string, Uint8ClampedArray>()
  #cue: CharacterCue = 'idle'
  #mood: MoodLevel = 'neutral'
  #reply: ReplyKey | null = null
  #variant = 0
  #mouth = 0
  #shown = ''
  #feeling = ''
  #turn = 0
  #shownAt = -Infinity
  #timer: number | undefined

  constructor(canvas: HTMLCanvasElement, folder: string, sheet: Sheet) {
    this.#folder = folder
    this.#sheet = sheet
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')!
  }

  async load(): Promise<void> {
    await Promise.all(this.#sheet.files.map(async name => {
      const image = await createImageBitmap(await (await fetch(`${this.#folder}/${name}.webp`)).blob())
      const small = new OffscreenCanvas(ALPHA_GRID, ALPHA_GRID).getContext('2d', { willReadFrequently: true })!
      small.drawImage(image, 0, 0, ALPHA_GRID, ALPHA_GRID)
      this.#alpha.set(name, small.getImageData(0, 0, ALPHA_GRID, ALPHA_GRID).data)
      this.#images.set(name, image)
    }))
    this.#draw()
    this.#timer = window.setInterval(() => this.#draw(), FRAME_MS)
    this.#canvas.dataset.ready = ''
  }

  setCue(cue: CharacterCue): void {
    if (cue === 'happy' && this.#cue !== 'happy') this.#variant++
    this.#cue = cue
  }
  setMood(mood: MoodLevel): void { this.#mood = mood }
  setReply(key: ReplyKey | null): void { this.#reply = key }
  setMouth(open: number): void { this.#mouth = open }
  setHeading(): void {}

  hit(x: number, y: number): Zone | null {
    const { clientWidth: w, clientHeight: h } = this.#canvas
    const u = (x - (w - SIZE_PX) / 2) / SIZE_PX, v = (y - (h - FLOOR_PX - SIZE_PX)) / SIZE_PX
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null
    const at = Math.floor(v * ALPHA_GRID) * ALPHA_GRID + Math.floor(u * ALPHA_GRID)
    return (this.#alpha.get(this.#shown)?.[at * 4 + 3] ?? 0) > 60 ? (v < HEAD_SHARE ? 'head' : 'body') : null
  }

  dispose(): void { clearInterval(this.#timer) }

  #draw(): void {
    const now = performance.now()
    const feeling = pickSticker({ cue: this.#cue, mood: this.#mood, reply: this.#reply, variant: this.#variant })
    const asleep = feeling === 'sleep'
    if (feeling !== this.#feeling) { this.#feeling = feeling; this.#turn++ }
    const choice = [this.#sheet.picture[feeling]].flat()
    const next = choice[this.#turn % choice.length]!
    if (next !== this.#shown) { this.#shown = next; this.#shownAt = now } // pops only when the picture changes
    Object.assign(this.#canvas.dataset, { sticker: feeling, picture: next })

    const { clientWidth: w, clientHeight: h } = this.#canvas
    const width = Math.round(w * devicePixelRatio), height = Math.round(h * devicePixelRatio)
    if (this.#canvas.width !== width || this.#canvas.height !== height) Object.assign(this.#canvas, { width, height })
    const c = this.#ctx
    c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    c.clearRect(0, 0, w, h)
    c.imageSmoothingQuality = 'high'

    const t = now / 1000
    let stretch = 0.012 * Math.sin(t * (asleep ? 1.3 : 2.2)) + 0.03 * this.#mouth
    let tilt = 0
    if (this.#cue === 'held') tilt = 0.07 * Math.sin(t * 9)
    else if (this.#cue === 'dance') { tilt = 0.09 * Math.sin(t * 7); stretch += 0.03 * Math.sin(t * 14) }
    const pop = Math.min(1, (now - this.#shownAt) / POP_MS)
    stretch -= 0.12 * (1 - pop) * Math.cos(pop * Math.PI)

    c.translate(w / 2, h - FLOOR_PX) // everything bends around the point it stands on
    c.rotate(tilt)
    c.scale(1 - stretch / 2, 1 + stretch)
    c.save()
    if (asleep && this.#sheet.curled) { // without the drops on both sides of the hat
      c.beginPath()
      c.rect(-SIZE_PX * 0.31, -SIZE_PX, SIZE_PX * 0.64, SIZE_PX)
      c.rect(-SIZE_PX / 2, -SIZE_PX * 0.29, SIZE_PX, SIZE_PX * 0.29)
      c.clip()
    }
    c.drawImage(this.#images.get(this.#shown)!, -SIZE_PX / 2, -SIZE_PX, SIZE_PX, SIZE_PX)
    c.restore()
    if (asleep) this.#snore(t)
  }

  #snore(t: number): void {
    const c = this.#ctx
    c.lineJoin = 'round'
    for (let i = 0; i < 3; i++) {
      const p = (t / 3 + i / 3) % 1
      c.globalAlpha = Math.sin(p * Math.PI)
      c.font = `700 ${12 + 10 * p}px "Segoe UI", sans-serif`
      c.lineWidth = 4
      c.strokeStyle = '#2b2430'
      c.fillStyle = '#fffdf9'
      const { snore } = this.#sheet
      const x = snore.x + 18 * p + 4 * Math.sin(p * 9), y = snore.y - 46 * p
      c.strokeText('z', x, y)
      c.fillText('z', x, y)
    }
    c.globalAlpha = 1
  }
}
