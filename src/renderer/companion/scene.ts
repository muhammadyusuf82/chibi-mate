import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { FigureId } from '../../shared/settings'
import type { CharacterCue, MoodLevel } from '../../shared/types'
import { putOnCap } from './cap'
import { applyChibi } from './chibi'
import type { Figure } from './figure'
import { poseAt } from './poses'

const HEIGHT_PX = 200
const FLOOR_PX = 6
const FOV = 18
/** Under a visor a bowed head has no face, so the boy bows less. */
const VISOR_NOD = 0.25
const EXPRESSIONS = ['happy', 'angry', 'sad', 'relaxed', 'surprised'] as const
type Face = Partial<Record<(typeof EXPRESSIONS)[number], number>>

const MOOD_FACE: Record<MoodLevel, Face> = {
  joyful: { happy: 0.7 }, friendly: { relaxed: 0.35 }, neutral: {}, grumpy: { angry: 0.5 }, offended: { angry: 0.9 }
}
const CUE_FACE: Partial<Record<CharacterCue, Face>> = {
  hurt: { sad: 1 }, happy: { happy: 1 }, wave: { happy: 0.8 }, dance: { happy: 1 }, refuse: { angry: 0.7 },
  held: { surprised: 0.6 }, fall: { surprised: 1 }, sleep: { relaxed: 0.4 }
}

export class CharacterScene implements Figure {
  #canvas: HTMLCanvasElement
  #renderer: THREE.WebGLRenderer
  #scene = new THREE.Scene()
  #camera: THREE.PerspectiveCamera
  #root = new THREE.Group()
  #figure: FigureId
  #vrm: VRM | null = null
  /** Files of the older format look the other way, so sideways and forward swap signs in them. */
  #flip = 1
  #hips = new THREE.Vector3()
  #leg = 1
  #cue: CharacterCue = 'idle'
  #cueAt = 0
  #mood: MoodLevel = 'neutral'
  #heading: -1 | 0 | 1 = 0
  #mouth = 0
  #time = 0
  #last = 0
  #frame = 0
  #nextBlink = 2
  #pixel = new THREE.WebGLRenderTarget(1, 1)
  #alpha = new Uint8Array(4)

  constructor(canvas: HTMLCanvasElement, figure: FigureId) {
    this.#figure = figure
    this.#canvas = canvas
    this.#renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
    this.#renderer.setClearColor(0, 0)
    const { clientWidth: w, clientHeight: h } = canvas
    this.#renderer.setPixelRatio(devicePixelRatio)
    this.#renderer.setSize(w, h, false)

    // The figure is one unit tall and takes HEIGHT_PX of the window, standing FLOOR_PX above its lower edge.
    const viewHeight = h / HEIGHT_PX
    this.#camera = new THREE.PerspectiveCamera(FOV, w / h, 0.1, 50)
    this.#camera.position.set(0, viewHeight / 2 - FLOOR_PX / HEIGHT_PX, viewHeight / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)))
    const sun = new THREE.DirectionalLight(0xffffff, 2.6)
    sun.position.set(0.6, 1.4, 2)
    this.#scene.add(this.#root, sun, new THREE.AmbientLight(0xffffff, 0.7))
  }

  /** The face and the pose already say it. */
  setReply(): void {}

  async load(): Promise<void> {
    const loader = new GLTFLoader()
    loader.register(parser => new VRMLoaderPlugin(parser))
    const vrm = (await loader.loadAsync(`/character/${this.#figure}.vrm`)).userData.vrm as VRM
    VRMUtils.removeUnnecessaryVertices(vrm.scene)
    VRMUtils.combineSkeletons(vrm.scene)
    vrm.scene.traverse(o => { o.frustumCulled = false })
    if (vrm.meta.metaVersion === '0') {
      VRMUtils.rotateVRM0(vrm)
      this.#flip = -1
    }
    if (this.#figure === 'boy') putOnCap(vrm)
    applyChibi(vrm, this.#figure)

    // Measure the standing figure, then fit it: feet on zero, one unit tall.
    this.#vrm = vrm
    this.#hips.copy(vrm.humanoid.getNormalizedBoneNode('hips')!.position)
    this.#pose(poseAt('idle', 0), 1)
    vrm.update(0)
    vrm.scene.updateMatrixWorld(true)
    const box = measure(vrm.scene)
    const y = (b: VRMHumanBoneName) => vrm.humanoid.getRawBoneNode(b)!.getWorldPosition(new THREE.Vector3()).y
    const tall = box.max.y - box.min.y
    this.#leg = y('hips') - box.min.y
    this.#canvas.dataset.headRatio = String(tall / (box.max.y - y('head')))
    vrm.scene.position.y = -box.min.y
    this.#root.scale.setScalar(1 / tall)
    this.#root.add(vrm.scene)
    this.#scene.updateMatrixWorld(true)
    vrm.springBoneManager?.reset()

    // The first frame compiles the shaders and takes long; "ready" means it is on screen.
    this.#renderer.render(this.#scene, this.#camera)
    this.hit(0, 0) // drawing off screen needs shaders of its own; without this the first touch would freeze
    this.#last = performance.now()
    this.#frame = requestAnimationFrame(now => {
      this.#tick(now)
      this.#frame = requestAnimationFrame(t => { this.#canvas.dataset.ready = ''; this.#tick(t) })
    })
  }

  setCue(c: CharacterCue): void {
    if (c === this.#cue) return
    this.#cue = c
    this.#cueAt = this.#time
  }
  setMood(l: MoodLevel): void { this.#mood = l }
  setHeading(h: -1 | 0 | 1): void { this.#heading = h }
  setMouth(open: number): void { this.#mouth = open }

  /** What is drawn at this point of the canvas. */
  hit(x: number, y: number): 'head' | 'body' | null {
    if (!this.#vrm) return null
    const { clientWidth: w, clientHeight: h } = this.#canvas
    if (x < 0 || y < 0 || x >= w || y >= h) return null
    // draw just that one pixel and look at its alpha
    this.#camera.setViewOffset(w, h, x, y, 1, 1)
    this.#renderer.setRenderTarget(this.#pixel)
    this.#renderer.clear()
    this.#renderer.render(this.#scene, this.#camera)
    this.#renderer.readRenderTargetPixels(this.#pixel, 0, 0, 1, 1, this.#alpha)
    this.#renderer.setRenderTarget(null)
    this.#camera.clearViewOffset()
    if (this.#alpha[3]! < 40) return null
    const neck = this.#vrm.humanoid.getRawBoneNode('head')!.getWorldPosition(new THREE.Vector3()).project(this.#camera)
    return y < ((1 - neck.y) / 2) * h ? 'head' : 'body'
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame)
    if (this.#vrm) VRMUtils.deepDispose(this.#vrm.scene)
    this.#pixel.dispose()
    this.#renderer.dispose()
  }

  #tick = (now: number): void => {
    this.#frame = requestAnimationFrame(this.#tick)
    const interval = this.#cue === 'sleep' ? 100 : 33
    if (now - this.#last < interval - 4) return
    const dt = Math.min(0.1, (now - this.#last) / 1000)
    this.#last = now
    this.#time += dt
    this.#animate(dt)
    // moved to a monitor with another scale
    if (this.#renderer.getPixelRatio() !== devicePixelRatio) this.#renderer.setPixelRatio(devicePixelRatio)
    this.#renderer.render(this.#scene, this.#camera)
  }

  #animate(dt: number): void {
    const vrm = this.#vrm!
    this.#pose(poseAt(this.#cue, this.#time - this.#cueAt), 1 - Math.exp(-dt / 0.08))

    const seated = this.#cue === 'sit' || this.#cue === 'sleep'
    const turnedAway = this.#mood === 'offended' && (this.#cue === 'idle' || this.#cue === 'sit')
    const yaw = this.#cue === 'walk' ? this.#heading * 1.2 : turnedAway ? (140 / 180) * Math.PI : seated ? 0.45 : 0
    this.#root.rotation.y = THREE.MathUtils.damp(this.#root.rotation.y, yaw, 7, dt)

    const face: Face = CUE_FACE[this.#cue] ?? MOOD_FACE[this.#mood]
    const faces = vrm.expressionManager
    for (const e of EXPRESSIONS) faces?.setValue(e, THREE.MathUtils.damp(faces.getValue(e) ?? 0, face[e] ?? 0, 10, dt))
    // the boy's own resting face looks stern, so his file has a kinder one; it gives way to the others
    faces?.setValue('neutral', Math.max(0, 1 - EXPRESSIONS.reduce((sum, e) => sum + (faces.getValue(e) ?? 0), 0)))
    faces?.setValue('blink', this.#blink((face.happy ?? 0) > 0.6))
    faces?.setValue('aa', THREE.MathUtils.damp(faces.getValue('aa') ?? 0, this.#mouth, 25, dt))
    vrm.update(dt)
  }

  #blink(smilingEyes: boolean): number {
    if (this.#cue === 'sleep') return 1
    if (smilingEyes) return 0 // the happy face already closes the eyes
    const since = this.#time - this.#nextBlink
    if (since > 0.16) this.#nextBlink = this.#time + 2 + Math.random() * 4
    return since > 0 ? Math.sin((Math.min(since, 0.16) / 0.16) * Math.PI) : 0
  }

  #touched = new Set<VRMHumanBoneName>()
  #target = new THREE.Quaternion()
  #euler = new THREE.Euler()

  /** Moves every bone the given share of the way to its place, so cues melt into each other. */
  #pose({ bones, offset }: ReturnType<typeof poseAt>, share: number): void {
    const { humanoid } = this.#vrm!
    for (const name of Object.keys(bones) as VRMHumanBoneName[]) this.#touched.add(name)
    for (const name of this.#touched) {
      let [x, y, z] = bones[name] ?? [0, 0, 0]
      if (this.#figure === 'boy' && x > 0 && (name === 'head' || name === 'neck')) x *= VISOR_NOD
      humanoid.getNormalizedBoneNode(name)?.quaternion.slerp(this.#target.setFromEuler(this.#euler.set(x * this.#flip, y, z * this.#flip)), share)
    }
    const hips = humanoid.getNormalizedBoneNode('hips')!.position
    const [x, y, z] = offset
    hips.lerp(new THREE.Vector3(x * this.#flip, y, z * this.#flip).multiplyScalar(this.#leg).add(this.#hips), share)
  }
}

/** Bounds of what is actually visible, with bones applied. */
function measure(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3()
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return
    if (o instanceof THREE.SkinnedMesh) {
      o.skeleton.update()
      o.computeBoundingBox()
      box.union(o.boundingBox!.clone().applyMatrix4(o.matrixWorld))
    } else box.expandByObject(o, true)
  })
  return box
}
