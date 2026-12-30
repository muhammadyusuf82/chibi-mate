import type { CompanionEvent, Zone } from '../../shared/bridge'
import { CueMixer } from './cueMixer'
import { Gesture } from './gesture'
import { record, type Recording } from './mic'
import type { Figure } from './figure'
import { Talk } from './talk'
import { Voice } from './voice'
import type { Status } from './Hud'

const TICK_MS = 33
/** Windows usually gives the graphics back at once; after this long it will not. */
const RECOVERY_MS = 4000
/** Long enough to get from the character to its buttons. */
const LINGER_MS = 700

/** What is on the screen besides the figure. */
export interface View { bubble: string | null; status: Status | null; /** the cursor is here */ near: boolean; quiet: boolean }

/** Joins the figure, the voice, the mouse and the microphone, and follows what the main process says. */
export class Stage {
  #canvas: HTMLCanvasElement
  #scene: Figure
  #mixer = new CueMixer()
  #voice = new Voice(on => { this.#speaking = on; this.#mixer.setTalking(on) })
  #talk: Talk
  #gesture = new Gesture(e => {
    if (e === 'talkStart') this.#startListening()
    window.mate.gesture(e, this.#zone, this.#press)
    if (e === 'talkEnd') void this.#stopListening()
  })
  #zone: Zone = 'body'
  #pressed = false
  #over = false
  #pointer: { x: number; y: number } | null = null
  #micDeviceId: string | null = null
  #recording: Recording | null = null
  #speaking = false
  #press = 0
  #recovery: number | undefined
  #onView: (change: Partial<View>) => void
  #status: Status | null = null
  #near = false
  #leftAt = -Infinity
  #timer: number
  #unsubscribe: () => void
  #events = new AbortController()

  constructor(canvas: HTMLCanvasElement, scene: Figure, onView: (change: Partial<View>) => void) {
    this.#onView = onView
    this.#canvas = canvas
    this.#talk = new Talk(this.#voice, this.#mixer, bubble => onView({ bubble }))
    this.#scene = scene
    if (window.mate.test) Object.assign(window, { __mateScene: this.#scene, __mateFreeze: () => clearInterval(this.#timer) })
    this.#unsubscribe = window.mate.onEvent(e => this.#onEvent(e))
    this.#listenToMouse()
    this.#watchGraphics()
    this.#timer = window.setInterval(() => this.#tick(), TICK_MS)
    void this.#scene.load().then(() => window.mate.ready())
  }

  dispose(): void {
    clearInterval(this.#timer)
    clearTimeout(this.#recovery)
    this.#events.abort()
    this.#unsubscribe()
    this.#voice.stop()
    this.#scene.dispose()
  }

  #tick(): void {
    const now = performance.now()
    if (this.#pressed) this.#gesture.tick(now)
    this.#updateHit(now)
    const cue = this.#mixer.current(now)
    this.#scene.setCue(cue)
    const status = cue === 'listen' || cue === 'think' ? cue : null
    if (status !== this.#status) { this.#status = status; this.#onView({ status }) }
    this.#scene.setReply(this.#mixer.reply)
    this.#scene.setMouth(this.#speaking ? 0.45 + 0.4 * Math.sin(now / 55) * Math.sin(now / 130) : 0)
    this.#talk.tick(now)
  }

  // ---- mouse

  #listenToMouse(): void {
    const options = { signal: this.#events.signal }
    window.addEventListener('pointermove', e => {
      this.#pointer = { x: e.clientX, y: e.clientY }
      if (this.#pressed) this.#gesture.move(e.screenX, e.screenY, performance.now())
    }, options)
    document.documentElement.addEventListener('pointerleave', () => { this.#pointer = null }, options)
    window.addEventListener('pointerdown', e => {
      const zone = this.#scene.hit(e.clientX, e.clientY)
      if (e.button !== 0 || !zone) return
      this.#zone = zone
      this.#pressed = true
      this.#canvas.setPointerCapture(e.pointerId)
      this.#gesture.down(e.screenX, e.screenY, performance.now())
    }, options)
    const release = () => {
      if (!this.#pressed) return
      this.#pressed = false
      this.#gesture.up(performance.now())
    }
    window.addEventListener('pointerup', e => { if (e.button === 0) release() }, options)
    window.addEventListener('pointercancel', release, options)
    this.#canvas.addEventListener('lostpointercapture', release, options)
    window.addEventListener('contextmenu', e => {
      e.preventDefault()
      if (this.#scene.hit(e.clientX, e.clientY)) window.mate.openMenu()
    }, options)
  }

  /** Lets clicks through wherever nothing is drawn. */
  #updateHit(now: number): void {
    const p = this.#pointer
    const over = this.#pressed || (p !== null && (this.#scene.hit(p.x, p.y) !== null || (this.#near && !!document.elementFromPoint(p.x, p.y)?.closest('.hud button'))))
    if (over) this.#leftAt = now
    const near = !this.#pressed && now - this.#leftAt < LINGER_MS
    if (near !== this.#near) { this.#near = near; this.#onView({ near }) }
    if (over === this.#over) return
    this.#over = over
    this.#canvas.dataset.over = String(over)
    window.mate.setHit(over)
  }

  /** A heavy game or a driver update can take the graphics away; without them there is nothing to see or click. */
  #watchGraphics(): void {
    const options = { signal: this.#events.signal }
    this.#canvas.addEventListener('webglcontextlost', () => {
      clearTimeout(this.#recovery)
      this.#recovery = window.setTimeout(() => window.mate.reload(), RECOVERY_MS)
    }, options)
    this.#canvas.addEventListener('webglcontextrestored', () => clearTimeout(this.#recovery), options)
  }

  // ---- speech

  #startListening(): void {
    this.#press++
    this.#talk.startRecording()
    const recording = this.#recording = record(this.#micDeviceId)
    // the pose means "speak now", so it waits for the microphone
    recording.opened.then(() => { if (this.#recording === recording) this.#mixer.play('listen', performance.now()) }, () => {})
  }

  async #stopListening(): Promise<void> {
    const recording = this.#recording!
    const press = this.#press
    this.#recording = null
    this.#talk.stopRecording(performance.now())
    try {
      window.mate.speech(await recording.stop(), press)
    } catch (e) {
      console.warn('Microphone:', e)
      window.mate.speech(null, press)
    }
  }

  // ---- main process

  #onEvent(e: CompanionEvent): void {
    switch (e.type) {
      case 'body':
        this.#scene.setHeading(e.heading)
        return this.#mixer.setBase(e.cue)
      case 'mood':
        this.#canvas.dataset.mood = e.level
        return this.#scene.setMood(e.level)
      case 'prefs':
        this.#micDeviceId = e.micDeviceId
        this.#onView({ quiet: e.quiet })
    }
    this.#talk.handle(e, performance.now())
  }
}
