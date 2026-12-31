import type { VRMHumanBoneName } from '@pixiv/three-vrm'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { CharacterCue } from '../../shared/types'
import { poseAt, type Pose } from './poses'
import type { Look, Puppet } from './puppet'
import { RobotModel } from './robot'

type Bones = Pose['bones']
/** Its body is wider, its legs are shorter and its face is lost sooner, so some poses differ. */
const CHANGES: Partial<Record<CharacterCue, (bones: Bones) => Bones>> = {
  think: () => ({ rightUpperArm: [0, 0.8, 0.85], rightLowerArm: [0, 1.6, -0.55], leftUpperArm: [0, -0.75, -0.95], leftLowerArm: [0, -1.15, 0] }),
  refuse: () => ({ leftUpperArm: [0, -0.95, -0.75], leftLowerArm: [0, -1.25, 0], rightUpperArm: [0, 0.95, 0.75], rightLowerArm: [0, 1.25, 0] }),
  // a hand at the ear that the viewer sees
  listen: ({ rightUpperArm, rightLowerArm, leftUpperArm, leftLowerArm, ...rest }) =>
    ({ ...rest, rightUpperArm: [0, 0, 1.15], rightLowerArm: [0, 0.3, 0], leftUpperArm: [0, -0.1, 0.4], leftLowerArm: [0, -0.35, 1.15] })
}
const NOD = 0.3
export function robotPose(cue: CharacterCue, t: number): Pose {
  const { bones, offset } = poseAt(cue, t)
  const own: Bones = { ...bones, ...CHANGES[cue]?.(bones) }
  for (const name of ['neck', 'head'] as const) {
    const [x, y, z] = own[name] ?? [0, 0, 0]
    if (x > 0) own[name] = [x * NOD, y, z]
  }
  if (cue !== 'sit' && cue !== 'sleep') return { bones: own, offset }
  for (const name of ['leftLowerLeg', 'rightLowerLeg'] as const) own[name] = [(own[name]![0] - 0.25) * 0.7, 0, 0]
  return { bones: own, offset: [0, -0.3, 0] }
}

/** The robot as the scene sees it. */
export class RobotPuppet implements Puppet {
  readonly flip = 1
  readonly rest = -0.4
  #model = new RobotModel()
  #forget = (): void => {}

  get root(): THREE.Object3D { return this.#model.root }

  light(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    renderer.shadowMap.enabled = true
    const sun = new THREE.DirectionalLight(0xfff1e0, 2.3)
    sun.position.set(0.5, 2.3, 1.7)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.normalBias = 0.01
    sun.shadow.radius = 4
    Object.assign(sun.shadow.camera, { left: -0.9, right: 0.9, bottom: -0.9, top: 1.1 })
    scene.add(sun)
    // something for the glass to mirror; it lives only in the graphics card and is lost together with it
    let room: THREE.WebGLRenderTarget | null = null
    const mirror = () => {
      const maker = new THREE.PMREMGenerator(renderer)
      room?.dispose()
      room = maker.fromScene(new RoomEnvironment(), 0.04)
      maker.dispose()
      scene.environment = room.texture
    }
    mirror()
    scene.environmentIntensity = 0.3
    const canvas = renderer.domElement
    canvas.addEventListener('webglcontextrestored', mirror)
    this.#forget = () => { canvas.removeEventListener('webglcontextrestored', mirror); room?.dispose() }
  }

  pose(cue: CharacterCue, t: number): Pose { return robotPose(cue, t) }
  bone(name: VRMHumanBoneName): THREE.Object3D | null { return this.#model.bone(name) }
  joint(name: VRMHumanBoneName): THREE.Object3D { return this.#model.bone(name)! }
  look(look: Look): void { this.#model.eyes.show(look) }
  update(): void {}
  settle(): void {}
  dispose(): void { this.#forget(); this.#model.dispose() }
}
