import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Building blocks of the robot: soft closed shapes that carry their own colour, so that many of them make one mesh.

export type Vec = [x: number, y: number, z: number]
type Shape = THREE.BufferGeometry

/** One smooth skin without texture coordinates, painted in one colour. */
function finish(shape: Shape, color: number): Shape {
  shape.deleteAttribute('uv')
  shape.deleteAttribute('normal')
  const skin = mergeVertices(shape, 1e-5)
  skin.computeVertexNormals()
  const { r, g, b } = new THREE.Color(color)
  const count = skin.attributes.position!.count
  skin.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => [r, g, b]).flat()), 3))
  return skin
}

/** Bends every point of a shape. */
export function bend(shape: Shape, f: (p: THREE.Vector3) => void): Shape {
  const at = shape.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  for (let i = 0; i < at.count; i++) {
    f(p.fromBufferAttribute(at, i))
    at.setXYZ(i, p.x, p.y, p.z)
  }
  shape.computeVertexNormals()
  return shape
}

/** An egg for `square` = 2, closer to a box with round corners as it grows. */
export function blob(color: number, size: Vec, at: Vec = [0, 0, 0], { square = 2, turn = [0, 0, 0] as Vec, fine = 28 } = {}): Shape {
  const shape = finish(new THREE.SphereGeometry(1, fine, Math.round(fine * 0.7)), color)
  bend(shape, p => {
    const r = (Math.abs(p.x) ** square + Math.abs(p.y) ** square + Math.abs(p.z) ** square) ** (-1 / square)
    p.multiplyScalar(r).multiply(new THREE.Vector3(...size))
  })
  return shape.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1)))
}

/** A closed grid: `f` gives a point for u and v, u goes round. */
function grid(color: number, nu: number, nv: number, f: (u: number, v: number) => THREE.Vector3): Shape {
  const points: number[] = [], index: number[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) points.push(...f(i / nu, j / nv).toArray())
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * nu + i, b = j * nu + ((i + 1) % nu), c = a + nu, d = b + nu
    index.push(a, d, b, a, c, d)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  shape.setIndex(index)
  return finish(shape, color)
}

/** A body of rotation around Y: pairs of height and radius, from the bottom up, smoothed. */
export function turned(color: number, profile: [y: number, r: number][], [sx, sz]: [number, number] = [1, 1], round = 40): Shape {
  const curve = new THREE.CatmullRomCurve3(profile.map(([y, r]) => new THREE.Vector3(r, y, 0)), false, 'centripetal')
  return grid(color, round, profile.length * 6, (u, v) => {
    const p = curve.getPoint(v), a = -u * 2 * Math.PI
    return new THREE.Vector3(Math.max(0, p.x) * Math.sin(a) * sx, p.y, Math.max(0, p.x) * Math.cos(a) * sz)
  })
}

/** A soft band along a line. `up` tells where its flat side looks; the size may change on the way. */
export function band(color: number, line: THREE.Vector3[], up: (at: THREE.Vector3, s: number) => THREE.Vector3, size: (s: number) => [half: number, thick: number], { closed = false, steps = 28 } = {}): Shape {
  const curve = new THREE.CatmullRomCurve3(line, closed, 'centripetal')
  return grid(color, 14, steps, (u, v) => {
    const at = curve.getPoint(v), along = curve.getTangent(v)
    const out = up(at, v).clone().addScaledVector(along, -up(at, v).dot(along)).normalize()
    const side = new THREE.Vector3().crossVectors(along, out)
    // both ends are rounded off
    const end = closed ? 1 : Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 14))
    const [half, thick] = size(v)
    const a = u * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a)
    const flat = (x: number) => Math.sign(x) * Math.abs(x) ** 0.7
    return at.addScaledVector(side, flat(c) * half * end).addScaledVector(out, flat(s) * thick * end)
  })
}

/** A padded sheet over a surface: u and v run over it, `skin` moves a point outwards by the last number. */
export function padded(color: number, skin: (u: number, v: number, out: number) => THREE.Vector3, thick: number, nu = 72, nv = 26): Shape {
  const points: number[] = [], index: number[] = []
  const swell = (u: number, v: number) => thick * Math.sqrt(Math.max(0, (1 - Math.abs(2 * u - 1) ** 40) * (1 - Math.abs(2 * v - 1) ** 14)))
  for (const face of [1, -1]) {
    const base = points.length / 3
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) points.push(...skin(i / nu, j / nv, face * swell(i / nu, j / nv)).toArray())
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1
      index.push(...(face > 0 ? [a, b, d, a, d, c] : [a, d, b, a, c, d]))
    }
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  shape.setIndex(index)
  return finish(shape, color)
}

/** Lets a shape bend at a joint: weights go from the first bone to the second around `joint` along `axis`. */
export function jointed(shape: Shape, along: (p: THREE.Vector3) => number, joint: number, soft: number): Shape {
  const at = shape.attributes.position as THREE.BufferAttribute
  const bones: number[] = [], weights: number[] = []
  const p = new THREE.Vector3()
  for (let i = 0; i < at.count; i++) {
    const second = THREE.MathUtils.smoothstep(along(p.fromBufferAttribute(at, i)), joint - soft, joint + soft)
    bones.push(0, 1, 0, 0)
    weights.push(1 - second, second, 0, 0)
  }
  shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4))
  shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
  return shape
}
