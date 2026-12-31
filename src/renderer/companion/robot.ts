import type { VRMHumanBoneName } from '@pixiv/three-vrm'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RobotEyes } from './robotEyes'
import { band, bend, blob, jointed, padded, turned, type Vec } from './robotShapes'

// The robot is about one unit tall, stands on zero and looks to +Z; its left arm points to +X.
const COLOR = {
  shell: 0xe6ddd1, seam: 0x9d948a, dark: 0x34343a, darker: 0x232329, coat: 0xc9beb0, coatDark: 0xaa9d8e, line: 0x6d645c,
  shirt: 0x23262f, trousers: 0x1f222c, orange: 0xd8701f, orangeDark: 0xa84f14, glove: 0x3b3a3e, toe: 0xa39b92, sole: 0xe2dacf, tread: 0x5b5148
}
const JOINTS = {
  hips: [null, [0, 0.2, 0]], spine: ['hips', [0, 0.04, 0]], chest: ['spine', [0, 0.08, 0]], neck: ['chest', [0, 0.15, 0]], head: ['neck', [0, 0.03, 0]],
  leftUpperArm: ['chest', [0.135, 0.105, 0]], leftLowerArm: ['leftUpperArm', [0.1, 0, 0]],
  rightUpperArm: ['chest', [-0.135, 0.105, 0]], rightLowerArm: ['rightUpperArm', [-0.1, 0, 0]],
  leftUpperLeg: ['hips', [0.095, -0.01, 0]], leftLowerLeg: ['leftUpperLeg', [0, -0.075, 0]],
  rightUpperLeg: ['hips', [-0.095, -0.01, 0]], rightLowerLeg: ['rightUpperLeg', [0, -0.075, 0]]
} as const satisfies Partial<Record<VRMHumanBoneName, readonly [string | null, Vec]>>
type Joint = keyof typeof JOINTS
const SIDES = [['left', 1], ['right', -1]] as const
const OUTLINE = 0.0042

const soft = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
const hard = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 })
const outline = new THREE.MeshBasicMaterial({ color: 0x1d1a1c, side: THREE.BackSide })
outline.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${OUTLINE};`)
}

export class RobotModel {
  readonly root = new THREE.Group()
  readonly eyes = new RobotEyes()
  readonly #bones = {} as Record<Joint, THREE.Bone>

  constructor() {
    for (const [name, [parent, at]] of Object.entries(JOINTS) as [Joint, readonly [Joint | null, Vec]][]) {
      const bone = this.#bones[name] = new THREE.Bone()
      bone.name = name
      bone.position.set(...at)
      ;(parent ? this.#bones[parent] : this.root).add(bone)
    }
    this.root.updateMatrixWorld(true)
    this.#head()
    this.#torso()
    for (const [side, s] of SIDES) { this.#arm(side, s); this.#leg(side, s) }
  }

  bone(name: VRMHumanBoneName): THREE.Bone | null { return this.#bones[name as Joint] ?? null }

  dispose(): void {
    this.eyes.dispose()
    this.root.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
  }

  /** Shapes are given where they are on the standing robot; here they are hung on a bone. */
  #hang(joint: Joint, shapes: THREE.BufferGeometry[], material: THREE.Material): void {
    const bone = this.#bones[joint]
    const shape = mergeGeometries(shapes)
    shape.applyMatrix4(bone.matrixWorld.clone().invert())
    bone.add(solid(new THREE.Mesh(shape, material)), new THREE.Mesh(shape, outline))
  }

  #limb(upper: Joint, lower: Joint, shapes: THREE.BufferGeometry[]): void {
    const shape = mergeGeometries(shapes)
    const bones = [this.#bones[upper], this.#bones[lower]]
    for (const mesh of [solid(new THREE.SkinnedMesh(shape, soft)), new THREE.SkinnedMesh(shape, outline)]) {
      this.root.add(mesh)
      mesh.bind(new THREE.Skeleton(bones))
    }
  }

  #head(): void {
    const at: Vec = [0, 0.742, 0]
    const size = new THREE.Vector3(0.292, 0.262, 0.27)
    // turned around the axis of the look: in from the glass, over the thick rim, back over the head
    const open = 0.9
    const rim: [number, number][] = [[Math.cos(open + 0.05) * 0.86, Math.sin(open) * 0.9], [Math.cos(open) * 0.98, Math.sin(open) * 0.955], [Math.cos(open) * 1.035, Math.sin(open) * 1.0], [Math.cos(open + 0.07) * 1.03, Math.sin(open + 0.07) * 1.02]]
    const back: [number, number][] = Array.from({ length: 12 }, (_, i) => { const a = open + 0.2 + ((Math.PI - open - 0.2) * i) / 11; return [Math.cos(a), Math.sin(a)] })
    const shell = turned(COLOR.shell, [...rim, ...back].reverse(), [1, 1], 64)
    shell.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).applyMatrix4(new THREE.Matrix4().makeScale(...size.toArray())).translate(...at)

    const on = (a: number, forward: number, out = 1) => { // a point on the head: a goes from one ear over the top to the other
      const r = Math.sqrt(1 - forward ** 2) * out
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, forward * out).multiply(size).add(new THREE.Vector3(...at))
    }
    const outwards = (p: THREE.Vector3) => p.clone().sub(new THREE.Vector3(...at)).normalize()
    const arch = Array.from({ length: 15 }, (_, i) => on((Math.PI * i) / 14, -0.18, 1.0))
    const curved = (disc: THREE.BufferGeometry, s: number) => bend(disc, p => { p.x -= s * (p.y ** 2 + p.z ** 2) / 0.5 }).rotateY(s * 0.17).translate(s * 0.284, 0.725, -0.045)
    const parts = [shell, band(COLOR.dark, arch, outwards, () => [0.026, 0.012], { steps: 60 })]
    for (const s of [1, -1]) {
      const ear = Math.PI / 2 - s * 0.72
      const tip = on(ear, -0.18, 1.045)
      parts.push(
        blob(COLOR.dark, [0.021, 0.034, 0.018], tip.toArray(), { square: 2.4, turn: [0, 0, -s * 0.5] }),
        // the cup over the ear and the seam around it
        curved(blob(COLOR.seam, [0.01, 0.099, 0.099], [0, 0, 0], { square: 2.2 }), s),
        curved(blob(COLOR.shell, [0.014, 0.092, 0.092], [0, 0, 0], { square: 2.2 }), s),
        blob(COLOR.dark, [0.034, 0.046, 0.05], [s * 0.297, 0.742, -0.045], { square: 3 })
      )
    }
    this.#hang('head', parts, hard)
    const glass = this.eyes.mesh
    glass.scale.copy(size)
    glass.position.set(...at).applyMatrix4(this.#bones.head.matrixWorld.clone().invert())
    this.#bones.head.add(glass)
  }

  #torso(): void {
    const curve = (values: number[]) => { const c = new THREE.SplineCurve(values.map((r, i) => new THREE.Vector2(i / (values.length - 1), r))); return (v: number) => c.getPoint(v).y }
    const width = curve([0.183, 0.19, 0.188, 0.176, 0.15, 0.085]), depth = curve([0.142, 0.15, 0.148, 0.136, 0.115, 0.08])
    const gap = curve([0.2, 0.18, 0.18, 0.2, 0.3, 0.62])
    /** The coat: a runs around from the front, v from the hem up to the neck. */
    const coat = (a: number, v: number, out = 0) => {
      const s = Math.sin(a), c = Math.cos(a), r = (Math.abs(s) ** 2.4 + Math.abs(c) ** 2.4) ** (-1 / 2.4)
      return new THREE.Vector3((width(v) + out) * s * r, 0.185 + 0.315 * v, (depth(v) + out) * c * r)
    }
    const around = (from: number, to: number, out: number, more = 0) => (u: number, v: number, swell: number) => {
      const h = from + (to - from) * v, g = gap(h) + more
      return coat(g + (2 * Math.PI - 2 * g) * u, h, out + swell)
    }
    const flat = (p: THREE.Vector3) => new THREE.Vector3(p.x / 0.19 ** 2, 0, p.z / 0.15 ** 2).normalize()
    const strip = (color: number, from: [number, number], to: [number, number], half: number, thick = 0.006, out = 0.012) =>
      band(color, Array.from({ length: 6 }, (_, i) => coat(from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5, out)), flat, () => [half, thick], { steps: 16 })

    const parts = [
      turned(COLOR.shirt, [[0.19, 0], [0.19, 0.12], [0.26, 0.142], [0.36, 0.135], [0.45, 0.1], [0.5, 0.07], [0.51, 0]], [1.12, 0.94]),
      blob(COLOR.orange, [0.011, 0.011, 0.005], [0, 0.4, 0.121]),
      padded(COLOR.coat, around(0, 1, 0), 0.014),
      padded(COLOR.coatDark, around(0, 0.11, 0.005, -0.01), 0.013, 72, 8),
      // the collar lies around the neck and thickens into a hood behind
      band(COLOR.coat, Array.from({ length: 15 }, (_, i) => { const a = 0.55 + ((2 * Math.PI - 1.1) * i) / 14; return new THREE.Vector3(Math.sin(a) * 0.125, 0.478 + 0.012 * Math.cos(a), Math.cos(a) * 0.112 - 0.012) }),
        p => new THREE.Vector3(p.x, 0.04, p.z), s => { const back = Math.sin(Math.PI * s); return [0.026 + 0.022 * back, 0.022 + 0.026 * back] }, { steps: 44 })
    ]
    for (const [, s] of SIDES) parts.push(
      strip(COLOR.coatDark, [s * 0.215, 0.13], [s * 0.225, 0.8], 0.008, 0.007),
      strip(COLOR.orange, [s * 0.3, 0.68], [s * 0.29, 0.8], 0.011, 0.005, 0.014),
      strip(COLOR.line, [s * 0.62, 0.42], [s * 0.86, 0.2], 0.0125, 0.004, 0.012),
      strip(COLOR.coat, [s * 0.63, 0.41], [s * 0.85, 0.21], 0.0065, 0.004, 0.0155),
      band(COLOR.dark, [[0.8, 0.95], [0.86, 0.8], [0.98, 0.62], [1.15, 0.45], [1.45, 0.34], [1.9, 0.3]].map(([a, v]) => coat(s * a!, v!, 0.012)), flat, () => [0.023, 0.008]),
      band(COLOR.orange, [[0.8, 0.95], [0.86, 0.8], [0.98, 0.62], [1.1, 0.5]].map(([a, v]) => coat(s * a!, v!, 0.016)), flat, () => [0.017, 0.008])
    )
    // the backpack
    parts.push(
      blob(COLOR.dark, [0.13, 0.135, 0.075], [0, 0.375, -0.195], { square: 3.2 }),
      blob(COLOR.orange, [0.142, 0.085, 0.085], [0, 0.3, -0.2], { square: 3 }),
      blob(COLOR.orangeDark, [0.1, 0.055, 0.03], [0, 0.29, -0.28], { square: 3 }),
      blob(COLOR.orange, [0.09, 0.028, 0.05], [0, 0.5, -0.2], { square: 2.6 })
    )
    this.#hang('chest', parts, soft)
    this.#hang('hips', [blob(COLOR.trousers, [0.165, 0.062, 0.128], [0, 0.198, 0], { square: 2.4 })], soft)
  }

  #arm(side: 'left' | 'right', s: number): void {
    const x = 0.135, y = 0.425
    // a puffy sleeve: a fold at the elbow, a cuff at the end; drawn upright and then laid along the arm
    const sleeve = turned(COLOR.coat, [[-0.03, 0], [-0.025, 0.045], [0.02, 0.066], [0.07, 0.069], [0.1, 0.064], [0.13, 0.071], [0.165, 0.073], [0.185, 0.066], [0.19, 0.04], [0.186, 0]])
    const cuff = turned(COLOR.coatDark, [[0.165, 0.055], [0.167, 0.07], [0.178, 0.073], [0.19, 0.068], [0.193, 0.05], [0.19, 0]])
    const lay = new THREE.Matrix4().makeRotationZ(-s * Math.PI / 2).setPosition(s * x, y, 0)
    const arm = [sleeve, cuff].map(g => jointed(g.applyMatrix4(lay), p => p.x * s - x, 0.1, 0.04))
    this.#limb(`${side}UpperArm`, `${side}LowerArm`, arm)
    const hand = s * (x + 0.225)
    this.#hang(`${side}LowerArm`, [
      blob(COLOR.dark, [0.03, 0.047, 0.047], [s * (x + 0.195), y, 0], { square: 2.6 }),
      blob(COLOR.glove, [0.05, 0.041, 0.047], [hand, y, 0.002], { square: 2.5 }),
      blob(COLOR.glove, [0.026, 0.02, 0.02], [hand - s * 0.006, y + 0.004, 0.046], { turn: [0, -s * 0.7, 0] }),
      blob(COLOR.orange, [0.014, 0.017, 0.017], [hand + s * 0.01, y + 0.004, 0.06]),
      ...[-0.027, 0.001, 0.028].map(z => blob(COLOR.orange, [0.019, 0.03, 0.0135], [hand + s * 0.036, y - 0.004, z], { square: 2.4 }))
    ], soft)
  }

  #leg(side: 'left' | 'right', s: number): void {
    const x = s * 0.095
    const trouser = turned(COLOR.trousers, [[0.052, 0], [0.054, 0.05], [0.075, 0.074], [0.11, 0.08], [0.15, 0.084], [0.2, 0.078], [0.225, 0.04], [0.23, 0]])
    trouser.translate(x, 0, 0)
    this.#limb(`${side}UpperLeg`, `${side}LowerLeg`, [jointed(trouser, p => -p.y, -0.115, 0.03)])
    const shoe = (shape: THREE.BufferGeometry) => shape.applyMatrix4(new THREE.Matrix4().makeRotationY(s * 0.16).setPosition(x + s * 0.006, 0, 0.02))
    const upper = bend(blob(COLOR.dark, [0.062, 0.05, 0.098], [0, 0.052, 0], { square: 2.5 }), p => { p.y *= p.z > 0 ? 1 - 1.6 * p.z : 1 })
    this.#hang(`${side}LowerLeg`, [
      upper,
      blob(COLOR.toe, [0.0635, 0.036, 0.05], [0, 0.043, 0.058], { square: 2.4 }),
      blob(COLOR.orange, [0.0665, 0.027, 0.034], [0, 0.058, -0.03], { square: 2.8, turn: [0.5, 0, 0] }),
      blob(COLOR.toe, [0.024, 0.009, 0.04], [0, 0.091, 0.03], { square: 2.6, turn: [0.45, 0, 0] }),
      blob(COLOR.sole, [0.07, 0.0165, 0.108], [0, 0.0175, 0.002], { square: 3 }),
      blob(COLOR.tread, [0.06, 0.006, 0.097], [0, 0.0035, 0.002], { square: 3 }),
      ...[-0.06, -0.025, 0.012, 0.05].map(z => blob(COLOR.sole, [0.045, 0.003, 0.004], [0, -0.0015, z], { square: 3 }))
    ].map(shoe), soft)
  }
}

function solid<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
