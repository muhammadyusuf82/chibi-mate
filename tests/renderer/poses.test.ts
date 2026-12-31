import { poseAt, type Pose } from '../../src/renderer/companion/poses'
import { robotPose } from '../../src/renderer/companion/robotPuppet'
import { CUES } from '../../src/shared/types'

const angles = (p: Pose) => Object.entries(p.bones).flatMap(([bone, r]) => r.map((v, i) => [`${bone}.${'xyz'[i]}`, v] as const))

describe.each([['VRM', poseAt], ['робот', robotPose]] as const)('%s', (_, poseAt) => {
test.each(CUES)('%s: углы конечны и разумны', cue => {
  for (let t = 0; t <= 10; t += 0.05) {
    const p = poseAt(cue, t)
    for (const [name, v] of angles(p)) {
      expect(Number.isFinite(v), `${name} at ${t}`).toBe(true)
      expect(Math.abs(v), `${name} at ${t}`).toBeLessThanOrEqual(Math.PI)
    }
    expect(p.offset.every(Number.isFinite)).toBe(true)
  }
})
test.each(CUES)('%s: движение без рывков', cue => {
  for (let t = 0; t < 10; t += 0.016) {
    const a = Object.fromEntries(angles(poseAt(cue, t)))
    for (const [name, v] of angles(poseAt(cue, t + 0.016))) expect(Math.abs(v - (a[name] ?? 0)), `${name} at ${t}`).toBeLessThan(0.2)
  }
})
test('позы отличаются друг от друга', () => {
  const seen = new Set(CUES.map(c => JSON.stringify(poseAt(c, 0.4))))
  expect(seen.size).toBe(CUES.length)
})
})
test('робот почти не опускает голову: под стеклом иначе не видно лица', () => {
  for (const cue of CUES) for (let t = 0; t < 5; t += 0.1) expect((robotPose(cue, t).bones.head?.[0] ?? 0) + (robotPose(cue, t).bones.neck?.[0] ?? 0)).toBeLessThan(0.2)
})
