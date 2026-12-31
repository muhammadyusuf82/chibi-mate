import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { putOnCap } from './cap'
import { applyChibi, type VrmFigure } from './chibi'
import { poseAt, type Pose } from './poses'
import { FEELINGS, type Puppet } from './puppet'

/** Under a visor a bowed head has no face, so the boy bows less. */
const VISOR_NOD = 0.25

/** A figure from a .vrm file. */
export async function loadVrm(figure: VrmFigure): Promise<Puppet> {
  const loader = new GLTFLoader()
  loader.register(parser => new VRMLoaderPlugin(parser))
  const vrm = (await loader.loadAsync(`/character/${figure}.vrm`)).userData.vrm as VRM
  VRMUtils.removeUnnecessaryVertices(vrm.scene)
  VRMUtils.combineSkeletons(vrm.scene)
  vrm.scene.traverse(o => { o.frustumCulled = false })
  const old = vrm.meta.metaVersion === '0'
  if (old) VRMUtils.rotateVRM0(vrm)
  if (figure === 'boy') putOnCap(vrm)
  applyChibi(vrm, figure)

  return {
    root: vrm.scene,
    flip: old ? -1 : 1,
    rest: 0,
    light(scene) {
      const sun = new THREE.DirectionalLight(0xffffff, 2.6)
      sun.position.set(0.6, 1.4, 2)
      scene.add(sun, new THREE.AmbientLight(0xffffff, 0.7))
    },
    pose: (cue, t) => (figure === 'boy' ? underVisor(poseAt(cue, t)) : poseAt(cue, t)),
    bone: name => vrm.humanoid.getNormalizedBoneNode(name),
    joint: name => vrm.humanoid.getRawBoneNode(name)!,
    look(look) {
      const faces = vrm.expressionManager
      for (const f of FEELINGS) faces?.setValue(f, look[f])
      // the boy's own resting face looks stern, so his file has a kinder one; it gives way to the others
      faces?.setValue('neutral', Math.max(0, 1 - FEELINGS.reduce((sum, f) => sum + look[f], 0)))
      faces?.setValue('blink', look.blink)
      faces?.setValue('aa', look.mouth)
    },
    update: dt => vrm.update(dt),
    settle: () => vrm.springBoneManager?.reset(),
    dispose: () => VRMUtils.deepDispose(vrm.scene)
  }
}

function underVisor({ bones, offset }: Pose): Pose {
  const less = (name: VRMHumanBoneName): Pose['bones'] => {
    const [x, y, z] = bones[name] ?? [0, 0, 0]
    return x > 0 ? { [name]: [x * VISOR_NOD, y, z] } : {}
  }
  return { bones: { ...bones, ...less('head'), ...less('neck') }, offset }
}
