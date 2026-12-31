import * as THREE from 'three'
import { eyeOutline } from '../../src/renderer/companion/robotEyes'
import { RobotModel } from '../../src/renderer/companion/robot'
import type { Look } from '../../src/renderer/companion/puppet'
import { poseAt } from '../../src/renderer/companion/poses'
import { CUES } from '../../src/shared/types'

const calm: Look = { happy: 0, angry: 0, sad: 0, relaxed: 0, surprised: 0, blink: 0, mouth: 0 }
const eye = (look: Partial<Look>, side: 1 | -1 = 1) => {
  const points = eyeOutline({ ...calm, ...look }, side)
  const xs = points.map(p => p.x), mid = points[Math.floor(points.length / 2)]!
  return {
    points, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...points.map(p => p.top)) - Math.min(...points.map(p => p.bottom)),
    mid, inner: points.at(side > 0 ? 3 : -4)!, outer: points.at(side > 0 ? -4 : 3)!
  }
}

test('спокойный глаз: высокая капсула', () => {
  const { width, height } = eye({})
  expect(height / width).toBeGreaterThan(1.4)
  expect(height / width).toBeLessThan(2)
})
test('моргание сжимает глаз в полоску, но он не исчезает', () => {
  expect(eye({ blink: 1 }).mid.top - eye({ blink: 1 }).mid.bottom).toBeLessThan(eye({}).height * 0.25)
  expect(eye({ blink: 1 }).mid.top - eye({ blink: 1 }).mid.bottom).toBeGreaterThan(0.005)
})
test('радость: дуга, середина выше краёв', () => {
  const { mid, inner, outer } = eye({ happy: 1 })
  expect(mid.bottom).toBeGreaterThan(inner.bottom + 0.01)
  expect(mid.bottom).toBeGreaterThan(outer.bottom + 0.01)
})
test.each([1, -1] as const)('злость и грусть наклоняют веко в разные стороны, глаз %s', side => {
  expect(eye({ angry: 1 }, side).inner.top).toBeLessThan(eye({ angry: 1 }, side).outer.top - 0.01)
  expect(eye({ sad: 1 }, side).inner.top).toBeGreaterThan(eye({ sad: 1 }, side).outer.top + 0.01)
})
test('удивление делает глаза больше, речь их оживляет', () => {
  expect(eye({ surprised: 1 }).width).toBeGreaterThan(eye({}).width * 1.15)
  expect(eye({ mouth: 1 }).height).not.toBeCloseTo(eye({}).height, 3)
})
test('верх глаза нигде не ниже низа, даже когда всё сразу', () => {
  for (const look of [calm, { ...calm, happy: 1, angry: 1 }, { ...calm, sad: 1, blink: 1 }, { ...calm, happy: 0.5, relaxed: 1, mouth: 1 }]) {
    for (const p of eyeOutline(look, 1)) expect(p.top).toBeGreaterThanOrEqual(p.bottom)
  }
})

describe('фигура', () => {
  const robot = new RobotModel()
  robot.root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(robot.root, true)
  test('стоит на нуле, ростом около единицы, лицом к зрителю', () => {
    expect(box.min.y).toBeGreaterThan(-0.01)
    expect(box.min.y).toBeLessThan(0.01)
    expect(box.max.y).toBeGreaterThan(0.95)
    expect(box.max.y).toBeLessThan(1.08)
    expect(robot.eyes.mesh.getWorldPosition(new THREE.Vector3()).z).toBeGreaterThan(-0.05)
  })
  test('есть все кости, которыми двигают позы', () => {
    for (const cue of CUES) for (const bone of Object.keys(poseAt(cue, 0.3).bones)) expect(robot.bone(bone as 'head'), `${cue}: ${bone}`).not.toBeNull()
  })
  test('левая и правая стороны одинаковы', () => expect(box.max.x).toBeCloseTo(-box.min.x, 2))
  test('лёгкая: немного вызовов отрисовки', () => {
    let meshes = 0
    robot.root.traverse(o => { if (o instanceof THREE.Mesh) meshes++ })
    expect(meshes).toBeLessThan(30)
  })
})
