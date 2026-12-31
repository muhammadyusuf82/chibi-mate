import type { VRMHumanBoneName } from '@pixiv/three-vrm'
import type * as THREE from 'three'
import type { CharacterCue } from '../../shared/types'
import type { Pose } from './poses'

export const FEELINGS = ['happy', 'angry', 'sad', 'relaxed', 'surprised'] as const
/** How strongly each feeling shows, the eyelids and the mouth, all from 0 to 1. */
export type Look = Record<(typeof FEELINGS)[number] | 'blink' | 'mouth', number>

/** A solid figure the scene can move: its bones, its face and the light it is made for. */
export interface Puppet {
  root: THREE.Object3D
  /** Files of the older format look the other way, so sideways and forward swap signs in them. */
  flip: 1 | -1
  /** How far it turns from the viewer when nothing else decides, in radians. */
  rest: number
  light(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void
  pose(cue: CharacterCue, t: number): Pose
  /** The bone to be turned; without a turn the arms point sideways. */
  bone(name: VRMHumanBoneName): THREE.Object3D | null
  /** The place of that bone in the drawn figure. */
  joint(name: VRMHumanBoneName): THREE.Object3D
  look(look: Look): void
  update(dt: number): void
  /** The figure was moved as a whole: hair and clothes must not fly. */
  settle(): void
  dispose(): void
}
