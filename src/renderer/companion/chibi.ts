import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'

const BODY = 0.55
const HEAD = 2.6
/** Limbs get shorter, arms also plumper: [length, thickness]. Thicker legs would poke through the shorts. */
const LEG = [0.66, 1] as const
const ARM = [0.8, 1.4] as const

/**
 * Turns an ordinary VRM into a chibi: the body shrinks, the head does not, limbs become stubby.
 * Works on the raw bones, because poses are applied to the normalised ones and never touch scale.
 */
export function applyChibi(vrm: VRM): void {
  const bone = (name: VRMHumanBoneName) => vrm.humanoid.getRawBoneNode(name)
  bone('hips')?.scale.setScalar(BODY)
  bone('head')?.scale.setScalar(HEAD)
  for (const side of ['left', 'right'] as const) {
    stubby(bone(`${side}UpperLeg`), bone(`${side}LowerLeg`), LEG)
    stubby(bone(`${side}UpperArm`), bone(`${side}LowerArm`), ARM)
  }
  vrm.scene.updateMatrixWorld(true)
}

type Bone = ReturnType<VRM['humanoid']['getRawBoneNode']>

/** Bones may point along any local axis; the child's position tells which one. */
function stubby(upper: Bone, lower: Bone, [length, thickness]: readonly [number, number]): void {
  if (!upper || !lower) return
  const along = lower.position.toArray().map(Math.abs)
  const axis = along.indexOf(Math.max(...along))
  upper.scale.fromArray([0, 1, 2].map(i => (i === axis ? length : thickness)))
}
