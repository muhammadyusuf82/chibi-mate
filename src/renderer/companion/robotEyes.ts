import * as THREE from 'three'
import type { Look } from './puppet'

// Sizes are parts of the helmet's own size, zero is the middle of the glass.
const EYE = { x: 0.35, y: -0.17, half: 0.092, tall: 0.165 }
const STEPS = 32
const { abs, max, min } = Math

/** The lit shape of one eye, as its upper and lower edge from left to right. `side` is 1 for the eye on +X. */
export function eyeOutline(look: Look, side: 1 | -1): { x: number; top: number; bottom: number }[] {
  const { happy, angry, sad, relaxed, surprised, blink, mouth } = look
  const half = EYE.half * (1 + 0.4 * happy + 0.25 * surprised + 0.45 * blink * (1 - happy))
  const tall = EYE.tall * (1 + 0.15 * surprised - 0.12 * mouth) * (1 - 0.88 * blink * (1 - happy))
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = (2 * i) / STEPS - 1 // from -1 to 1
    const edge = tall * max(0, 1 - abs(t) ** 2.6) ** (1 / 2.2)
    const inward = -t * side // 1 at the nose
    const lid = tall * (1 - 0.35 * relaxed - 0.6 * angry * (0.45 + inward) - 0.6 * sad * (0.45 - inward))
    const cheek = -tall + 1.45 * tall * happy * (1 - 0.95 * t * t)
    // closed eyes are lines that sag a little
    const sag = -0.035 * blink * (1 - happy) * (1 - t * t)
    const top = min(edge, lid), bottom = max(-edge, cheek)
    return { x: t * half, top: max(top, bottom) + sag, bottom: bottom + sag }
  })
}

const SIZE = 512
/** The picture covers the glass a little beyond its edge. */
const REACH = 0.84

/** The black glass of the helmet and the two lights behind it. */
export class RobotEyes {
  readonly mesh: THREE.Mesh
  #canvas: HTMLCanvasElement | null = null
  #texture: THREE.CanvasTexture | null = null
  #drawn = ''

  constructor() {
    const glass = new THREE.SphereGeometry(0.985, 48, 32, 0, Math.PI * 2, 0, 1.0).rotateX(Math.PI / 2).translate(0, 0, -0.55).scale(1, 1, 0.8).translate(0, 0, 0.55)
    const at = glass.attributes.position as THREE.BufferAttribute, uv = glass.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / REACH / 2 + 0.5, at.getY(i) / REACH / 2 + 0.5)
    this.mesh = new THREE.Mesh(glass, new THREE.MeshPhysicalMaterial({ color: 0x07090d, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.26, emissive: 0xffffff }))
    this.mesh.receiveShadow = true
  }

  show(look: Look): void {
    const key = Object.values(look).map(v => v.toFixed(2)).join()
    if (key === this.#drawn) return
    this.#drawn = key
    const material = this.mesh.material as THREE.MeshPhysicalMaterial
    if (!this.#texture) {
      this.#canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE })
      this.#texture = new THREE.CanvasTexture(this.#canvas)
      this.#texture.colorSpace = THREE.SRGBColorSpace
      this.#texture.anisotropy = 4
      material.emissiveMap = this.#texture
      material.needsUpdate = true
    }
    const g = this.#canvas!.getContext('2d')!
    g.fillStyle = '#000'
    g.fillRect(0, 0, SIZE, SIZE)
    const scale = SIZE / 2 / REACH
    for (const side of [1, -1] as const) {
      const points = eyeOutline(look, side)
      g.save()
      g.translate(SIZE / 2 + side * EYE.x * scale, SIZE / 2 - EYE.y * scale)
      g.beginPath()
      for (const p of points) g.lineTo(p.x * scale, -p.top * scale)
      for (const p of [...points].reverse()) g.lineTo(p.x * scale, -p.bottom * scale)
      g.closePath()
      g.shadowColor = '#2fb9cc'
      g.shadowBlur = 26
      g.fillStyle = '#8df0f2'
      g.fill()
      g.restore()
    }
    this.#texture.needsUpdate = true
  }

  dispose(): void {
    this.#texture?.dispose()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
