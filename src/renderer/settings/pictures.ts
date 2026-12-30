import { cut, layout, SIDE, type CutOptions, type Raw } from './cutter'

const MAX_SIDE = 2000 // plenty for pictures that are shown 176 pixels tall

/** A finished square picture; `url` is for showing it on the page. */
export interface Pic { id: number; raw: Raw; url: string; /** name of the file it came from */ from: string }

let ids = 0
const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width, height })
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}
function paint(raw: Raw): HTMLCanvasElement {
  const { canvas, context } = canvasOf(raw.width, raw.height)
  context.putImageData(new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height), 0, 0)
  return canvas
}

export const toPic = (raw: Raw, from: string): Pic => ({ id: ++ids, raw, from, url: paint(raw).toDataURL('image/png') })

/** Throws when the file is not a picture. */
export async function readImage(file: Blob): Promise<Raw> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
  const { canvas, context } = canvasOf(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const { width, height, data } = context.getImageData(0, 0, canvas.width, canvas.height)
  return { width, height, data }
}

/** Cuts one file; everything on one sheet keeps the same scale. */
export function toPics(sheet: Raw, from: string, options: CutOptions): Pic[] {
  const pieces = cut(sheet, options)
  if (pieces.length === 0) return []
  return layout(pieces).map(({ x, y, width, height }, i) => {
    const { context } = canvasOf(SIDE, SIDE)
    context.drawImage(paint(pieces[i]!), x, y, width, height)
    return toPic(context.getImageData(0, 0, SIDE, SIDE), from)
  })
}

export async function toWebp({ raw }: Pic): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>(done => paint(raw).toBlob(done, 'image/webp', 0.92))
  if (!blob) throw new Error('The picture could not be written')
  return new Uint8Array(await blob.arrayBuffer())
}

export async function loadOwn(who: string, count: number, version: number): Promise<Pic[]> {
  return Promise.all(Array.from({ length: count }, async (_, i) => toPic(await readImage(await (await fetch(`/own/${who}/${i}.webp?v=${version}`)).blob()), '')))
}
