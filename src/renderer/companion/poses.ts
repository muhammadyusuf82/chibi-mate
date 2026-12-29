import type { VRMHumanBoneName } from '@pixiv/three-vrm'
import type { CharacterCue } from '../../shared/types'

type Angles = [x: number, y: number, z: number]
export interface Pose {
  /** Radians on normalised humanoid bones; the character faces +Z, its left arm points to +X. */
  bones: Partial<Record<VRMHumanBoneName, Angles>>
  /** Shift of the hips, in leg lengths. */
  offset: Angles
}

const { sin, cos, PI } = Math
const wave = (t: number, perSecond: number, phase = 0) => sin(2 * PI * perSecond * t + phase)
/** 0…1 and back, smoothly. */
const pulse = (t: number, perSecond: number) => 0.5 - 0.5 * cos(2 * PI * perSecond * t)

const ARM = 1.2 // how far the arms hang down from the T-pose

const arms = (t: number): Pose['bones'] => ({
  leftUpperArm: [0, 0, -ARM + 0.03 * wave(t, 0.3)],
  rightUpperArm: [0, 0, ARM - 0.03 * wave(t, 0.3)],
  leftLowerArm: [0, -0.25, 0],
  rightLowerArm: [0, 0.25, 0]
})
const breathing = (t: number): Pose['bones'] => ({
  spine: [0.02 * wave(t, 0.3), 0, 0],
  chest: [0.02 * wave(t, 0.3, 0.5), 0, 0]
})
const pose = (t: number, bones: Pose['bones'], offset: Angles = [0, 0, 0]): Pose =>
  ({ bones: { ...breathing(t), ...arms(t), ...bones }, offset })

const seated: Pose['bones'] = {
  leftUpperLeg: [-1.45, 0.15, 0], rightUpperLeg: [-1.45, -0.15, 0],
  leftLowerLeg: [0.15, 0, 0], rightLowerLeg: [0.15, 0, 0]
}

const POSES: Record<CharacterCue, (t: number) => Pose> = {
  idle: t => pose(t, { head: [0.03 * wave(t, 0.2), 0.12 * wave(t, 0.07), 0.03 * wave(t, 0.11)], hips: [0, 0, 0.02 * wave(t, 0.15)] }),
  walk: t => {
    const s = wave(t, 1.4)
    return pose(t, {
      leftUpperLeg: [-0.55 * s, 0, 0], rightUpperLeg: [0.55 * s, 0, 0],
      leftLowerLeg: [0.45 * pulse(t + 0.18, 1.4), 0, 0], rightLowerLeg: [0.45 * pulse(t + 0.54, 1.4), 0, 0],
      leftUpperArm: [0.4 * s, 0, -ARM], rightUpperArm: [-0.4 * s, 0, ARM],
      hips: [0.04, 0.08 * s, 0.05 * wave(t, 1.4, 0.8)], head: [0, -0.06 * s, 0]
    }, [0, 0.04 * pulse(t, 2.8), 0])
  },
  sit: t => pose(t, {
    ...seated, spine: [0.08, 0, 0], head: [0.02, 0.18 * wave(t, 0.06), 0.05 * wave(t, 0.09)],
    leftLowerLeg: [0.25 + 0.2 * wave(t, 0.5), 0, 0], rightLowerLeg: [0.25 - 0.2 * wave(t, 0.5), 0, 0],
    leftUpperArm: [0.35, 0, -1.05], rightUpperArm: [0.35, 0, 1.05]
  }, [0, -0.4, 0]),
  sleep: t => pose(t, {
    ...seated, spine: [0.3 + 0.03 * wave(t, 0.15), 0, 0], neck: [0.2, 0, 0], head: [0.32 + 0.04 * wave(t, 0.15), 0, 0.16],
    leftUpperArm: [-0.3, 0, -1.15], rightUpperArm: [-0.3, 0, 1.15]
  }, [0, -0.4, 0]),
  listen: t => pose(t, {
    head: [0.05, 0.1, 0.2 + 0.03 * wave(t, 0.4)], spine: [0.08, 0, 0],
    rightUpperArm: [0, 0.5, 0.35], rightLowerArm: [0, 2.2, 0]
  }),
  think: t => pose(t, {
    head: [-0.18, 0.2 + 0.05 * wave(t, 0.3), 0.1 * wave(t, 0.25)],
    rightUpperArm: [0, 0.75, 1.0], rightLowerArm: [0, 2.15, 0],
    leftUpperArm: [0, -0.35, -1.0], leftLowerArm: [0, -1.4, 0]
  }),
  talk: t => pose(t, {
    head: [0.05 * wave(t, 1.1), 0.08 * wave(t, 0.4), 0.04 * wave(t, 0.7)],
    leftUpperArm: [0, -0.3 - 0.12 * wave(t, 0.8), -1.05], leftLowerArm: [0, -0.9 - 0.25 * wave(t, 0.8), 0],
    rightUpperArm: [0, 0.3 - 0.12 * wave(t, 0.6), 1.05], rightLowerArm: [0, 0.9 - 0.25 * wave(t, 0.6), 0]
  }),
  dance: t => {
    const s = wave(t, 1), d = wave(t, 0.5)
    return pose(t, {
      hips: [0, 0.35 * d, 0.14 * s], spine: [0, -0.2 * d, -0.14 * s], head: [0.06 * wave(t, 2), 0, 0.12 * s],
      leftUpperArm: [0, 0, 0.35 + 0.5 * s], rightUpperArm: [0, 0, -0.35 + 0.5 * s],
      leftLowerArm: [0, -0.9, 0.5], rightLowerArm: [0, 0.9, -0.5],
      leftUpperLeg: [-0.3 * pulse(t, 1), 0, 0.06], rightUpperLeg: [-0.3 * pulse(t + 0.5, 1), 0, -0.06],
      leftLowerLeg: [0.6 * pulse(t, 1), 0, 0], rightLowerLeg: [0.6 * pulse(t + 0.5, 1), 0, 0]
    }, [0, 0.1 * pulse(t, 2), 0])
  },
  wave: t => pose(t, {
    head: [0, 0, 0.12], rightUpperArm: [0, 0, -0.1], rightLowerArm: [0, 0, -0.6 + 0.4 * wave(t, 1.6)]
  }),
  refuse: t => pose(t, {
    head: [0.08, 0.38 * wave(t, 0.9), 0], spine: [-0.05, 0, 0],
    leftUpperArm: [0, -0.7, -0.95], leftLowerArm: [0, -1.75, 0],
    rightUpperArm: [0, 0.7, 0.95], rightLowerArm: [0, 1.75, 0]
  }),
  hurt: t => pose(t, {
    spine: [0.22, 0, 0], neck: [0.15, 0, 0], head: [0.32, 0.05 * wave(t, 0.5), 0],
    leftUpperArm: [0, -0.35, -1.2], rightUpperArm: [0, 0.35, 1.2], leftLowerArm: [0, -0.7, 0], rightLowerArm: [0, 0.7, 0]
  }),
  happy: t => pose(t, {
    head: [-0.08, 0, 0.1 * wave(t, 1.2)],
    leftUpperArm: [0, 0, 0.6 + 0.12 * wave(t, 1.6)], rightUpperArm: [0, 0, -0.6 - 0.12 * wave(t, 1.6)],
    leftLowerArm: [0, -0.3, 0.3], rightLowerArm: [0, 0.3, -0.3]
  }, [0, 0.12 * pulse(t, 1.6), 0]),
  held: t => pose(t, {
    hips: [0, 0, 0.1 * wave(t, 0.7)], head: [0.12, 0, -0.08 * wave(t, 0.7)],
    leftUpperArm: [0, 0, 0.95 + 0.05 * wave(t, 1)], rightUpperArm: [0, 0, -0.95 - 0.05 * wave(t, 1)],
    leftUpperLeg: [-0.25 + 0.25 * wave(t, 0.7), 0, 0.08], rightUpperLeg: [-0.25 - 0.25 * wave(t, 0.7), 0, -0.08],
    leftLowerLeg: [0.4, 0, 0], rightLowerLeg: [0.4, 0, 0]
  }),
  fall: t => pose(t, {
    head: [-0.2, 0, 0], leftUpperArm: [0, 0, 0.7 + 0.4 * wave(t, 2.5)], rightUpperArm: [0, 0, -0.7 - 0.4 * wave(t, 2.5, 1)],
    leftUpperLeg: [-0.4 + 0.3 * wave(t, 2), 0, 0.15], rightUpperLeg: [-0.4 - 0.3 * wave(t, 2), 0, -0.15],
    leftLowerLeg: [0.5, 0, 0], rightLowerLeg: [0.5, 0, 0]
  })
}

/** Where every bone should be `t` seconds into a cue. */
export const poseAt = (cue: CharacterCue, t: number): Pose => POSES[cue](t)
