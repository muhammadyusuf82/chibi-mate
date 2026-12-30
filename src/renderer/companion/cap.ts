import { MToonMaterial, type VRM } from '@pixiv/three-vrm'
import * as THREE from 'three'

// Everything is in metres, in the frame of the cap: the middle of its rim is zero, the visor looks to +Z.
const RADII = new THREE.Vector3(0.139, 0.122, 0.154)
const RIM = { y: 0.112, tilt: 0.17 }
const VISOR = { half: 1.15, length: 0.1, droop: 0.045, thickness: 0.007 }
const LINE = 0.0028
/** Hair ends up this deep under the cloth. */
const UNDER = 0.9
const COLOR = { cloth: 0x2fb5a6, shade: 0x1b7a7c, visor: 0x23968f, visorShade: 0x155d63, light: 0xfff3e2, lightShade: 0xd9d3c4, line: 0x12333b }

const cloth = (color: number, shade: number) =>
  new MToonMaterial({ color: new THREE.Color(color), shadeColorFactor: new THREE.Color(shade), shadingToonyFactor: 0.85, shadingShiftFactor: -0.1, side: THREE.DoubleSide })

/** Puts a baseball cap on the head and tucks the hair under it. Call it before the proportions are changed. */
export function putOnCap(vrm: VRM): void {
  const head = vrm.humanoid.getRawBoneNode('head')!
  const cap = new THREE.Group()
  cap.name = 'Cap'
  // older files look towards -Z
  if (vrm.meta.metaVersion === '0') cap.rotation.y = Math.PI
  const seat = new THREE.Group()
  seat.position.set(0, RIM.y, 0)
  seat.rotation.x = -RIM.tilt
  cap.add(seat)
  cap.updateMatrixWorld(true)
  tuckHair(vrm, head, seat.matrixWorld)

  const crown = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(RADII.x, RADII.y, RADII.z)
  const visor = visorGeometry()
  seat.add(
    new THREE.Mesh(crown, cloth(COLOR.cloth, COLOR.shade)), outline(crown),
    new THREE.Mesh(visor, cloth(COLOR.visor, COLOR.visorShade)), outline(visor),
    new THREE.Mesh(seams(), cloth(COLOR.shade, COLOR.visorShade)),
    new THREE.Mesh(letter(), cloth(COLOR.light, COLOR.lightShade))
  )
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.013, 16, 10).scale(1, 0.6, 1), cloth(COLOR.visor, COLOR.visorShade))
  button.position.y = RADII.y
  seat.add(button)
  head.add(cap)
}

/** A point on the crown, `out` times as far from its middle: 0 looks forward, `up` runs from the rim to the top. */
const onCrown = (angle: number, up: number, out = 1) =>
  new THREE.Vector3(Math.sin(angle) * Math.cos(up), Math.sin(up), Math.cos(angle) * Math.cos(up)).multiply(RADII).multiplyScalar(out)

function visorGeometry(): THREE.BufferGeometry {
  const across = 32, along = 8
  const position: number[] = [], index: number[] = []
  for (const side of [0, 1]) for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) {
    const u = (i / across) * 2 - 1, v = j / along
    const start = onCrown(u * VISOR.half, 0, 0.985)
    const reach = VISOR.length * Math.sqrt(Math.max(0, 1 - u * u)) * v
    const x = start.x * (1 + 0.12 * v * (1 - u * u))
    position.push(x, -VISOR.droop * (x / RADII.x) ** 2 * v - 0.012 * v - side * VISOR.thickness, start.z + reach)
  }
  const at = (side: number, i: number, j: number) => side * (along + 1) * (across + 1) + j * (across + 1) + i
  for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) {
    index.push(at(0, i, j), at(0, i, j + 1), at(0, i + 1, j), at(0, i + 1, j), at(0, i, j + 1), at(0, i + 1, j + 1))
    index.push(at(1, i, j), at(1, i + 1, j), at(1, i, j + 1), at(1, i + 1, j), at(1, i + 1, j + 1), at(1, i, j + 1))
  }
  for (let i = 0; i < across; i++) index.push(at(0, i, along), at(1, i, along), at(0, i + 1, along), at(0, i + 1, along), at(1, i, along), at(1, i + 1, along))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A slightly larger copy seen from the inside: the dark line the rest of the figure has too. */
function outline(shape: THREE.BufferGeometry): THREE.Mesh {
  const g = shape.clone()
  const p = g.getAttribute('position'), n = g.getAttribute('normal')
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * LINE, p.getY(i) + n.getY(i) * LINE, p.getZ(i) + n.getZ(i) * LINE)
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: COLOR.line, side: THREE.BackSide }))
}

function ribbon(points: THREE.Vector3[], width: number): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, width, 5)
}

function seams(): THREE.BufferGeometry {
  const lines = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map(k =>
    ribbon(Array.from({ length: 9 }, (_, i) => onCrown((k * Math.PI) / 3, (i / 8) * (Math.PI / 2 - 0.05), 1.001)), 0.0011))
  return merge(lines)
}

/** "M" across the front panel, following its curve. */
function letter(): THREE.BufferGeometry {
  const corners: [number, number][] = [[-0.2, 0.28], [-0.2, 0.74], [0, 0.46], [0.2, 0.74], [0.2, 0.28]]
  const strokes = corners.slice(1).map((to, i) => {
    const from = corners[i]!
    return ribbon(Array.from({ length: 6 }, (_, k) => onCrown(from[0] + (to[0] - from[0]) * (k / 5), from[1] + (to[1] - from[1]) * (k / 5), 1.004)), 0.0062)
  })
  const dots = corners.map(([a, up]) => {
    const p = onCrown(a, up, 1.004)
    return new THREE.SphereGeometry(0.0062, 8, 6).translate(p.x, p.y, p.z)
  })
  return merge([...strokes, ...dots])
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], index: number[] = []
  for (const g of parts) {
    const base = position.length / 3
    position.push(...g.getAttribute('position').array)
    normal.push(...g.getAttribute('normal').array)
    index.push(...Array.from(g.getIndex()!.array, i => i + base))
    g.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

/** Pulls the hair that would stick through the cloth back inside the crown. `seat` places the cap on the head. */
function tuckHair(vrm: VRM, head: THREE.Object3D, seat: THREE.Matrix4): void {
  const done = new Set<THREE.BufferGeometry>()
  const v = new THREE.Vector3()
  vrm.scene.traverse(o => {
    if (!(o instanceof THREE.SkinnedMesh) || done.has(o.geometry)) return
    const materials: THREE.Material[] = [o.material].flat()
    const bone = o.skeleton.bones.indexOf(head as THREE.Bone)
    if (bone < 0 || !materials.some(m => /hair/i.test(m.name))) return
    done.add(o.geometry)
    const toCap = seat.clone().invert().multiply(o.skeleton.boneInverses[bone]!).multiply(o.bindMatrix)
    const back = toCap.clone().invert()
    const p = o.geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(toCap)
      if (v.y < 0) continue
      const depth = Math.hypot(v.x / RADII.x, v.y / RADII.y, v.z / RADII.z)
      if (depth <= UNDER) continue
      v.multiplyScalar(UNDER / depth).applyMatrix4(back)
      p.setXYZ(i, v.x, v.y, v.z)
    }
    p.needsUpdate = true
  })
}
