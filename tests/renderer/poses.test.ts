import { poseAt, type Pose } from '../../src/renderer/companion/poses'
import { CUES } from '../../src/shared/types'

const angles = (p: Pose) => Object.entries(p.bones).flatMap(([bone, r]) => r.map((v, i) => [`${bone}.${'xyz'[i]}`, v] as const))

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
