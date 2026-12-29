import type { CompanionEvent, Zone } from '../../shared/bridge'
import { CueMixer } from './cueMixer'
import { Gesture } from './gesture'
import { record, type Recording } from './mic'
import { CharacterScene } from './scene'
import { Voice } from './voice'

const TICK_MS = 33
const bubbleTime = (text: string) => Math.max(4000, 60 * text.length)

/** Joins the figure, the voice, the mouse and the microphone, and follows what the main process says. */
export class Stage {
  #canvas: HTMLCanvasElement
  #onBubble: (text: string | null) => void
  #scene: CharacterScene
  #mixer = new CueMixer()
  #voice = new Voice(on => this.#onTalking(on))
  #gesture = new Gesture(e => {
    if (e === 'talkStart') this.#startListening()
    window.mate.gesture(e, this.#zone)
    if (e === 'talkEnd') void this.#stopListening()
  })
  #zone: Zone = 'body'
  #pressed = false
  #over = false
  #pointer: { x: number; y: number } | null = null
  #quiet = false
  #micDeviceId: string | null = null
  #recording: Recording | null = null
  #speaking = false
  #streamed = ''
  #bubbleUntil = Infinity
  #timer: number
  #unsubscribe: () => void
  #events = new AbortController()

  constructor(canvas: HTMLCanvasElement, onBubble: (text: string | null) => void) {
    this.#canvas = canvas
    this.#onBubble = onBubble
    this.#scene = new CharacterScene(canvas)
    if (window.mate.test) Object.assign(window, { __mateScene: this.#scene, __mateFreeze: () => clearInterval(this.#timer) })
    this.#unsubscribe = window.mate.onEvent(e => this.#onEvent(e))
    this.#listenToMouse()
    this.#timer = window.setInterval(() => this.#tick(), TICK_MS)
    void this.#scene.load('/character/default.vrm').then(() => window.mate.ready())
  }

  dispose(): void {
    clearInterval(this.#timer)
    this.#events.abort()
    this.#unsubscribe()
    this.#voice.stop()
    this.#scene.dispose()
  }

  #tick(): void {
    const now = performance.now()
    if (this.#pressed) this.#gesture.tick(now)
    this.#updateHit()
    this.#scene.setCue(this.#mixer.current(now))
    this.#scene.setMouth(this.#speaking ? 0.45 + 0.4 * Math.sin(now / 55) * Math.sin(now / 130) : 0)
    if (now > this.#bubbleUntil && !this.#voice.talking) this.#showBubble(null)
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
  #updateHit(): void {
    const over = this.#pressed || (this.#pointer !== null && this.#scene.hit(this.#pointer.x, this.#pointer.y) !== null)
    if (over === this.#over) return
    this.#over = over
    this.#canvas.dataset.over = String(over)
    window.mate.setHit(over)
  }

  // ---- speech

  #startListening(): void {
    this.#voice.stop()
    this.#showBubble(null)
    this.#mixer.play('listen', performance.now())
    this.#recording = record(this.#micDeviceId)
  }

  async #stopListening(): Promise<void> {
    const recording = this.#recording
    this.#recording = null
    try {
      window.mate.speech(await recording!.stop())
    } catch (e) {
      console.warn('Microphone:', e)
      window.mate.speech(null)
    }
  }

  #onTalking(on: boolean): void {
    this.#speaking = on
    this.#mixer.setTalking(on)
  }

  // ---- main process

  #onEvent(e: CompanionEvent): void {
    const now = performance.now()
    switch (e.type) {
      case 'cue': return this.#mixer.play(e.cue, now)
      case 'body':
        this.#scene.setHeading(e.heading)
        return this.#mixer.setBase(e.cue)
      case 'mood':
        this.#canvas.dataset.mood = e.level
        return this.#scene.setMood(e.level)
      case 'prefs':
        this.#quiet = e.quiet
        this.#micDeviceId = e.micDeviceId
        if (e.quiet) this.#voice.stop()
        return
      case 'text':
        if (!this.#streamed) this.#voice.stop()
        this.#streamed += e.delta
        this.#showBubble(this.#streamed)
        if (!this.#quiet) this.#voice.feed(e.delta)
        return
      case 'done':
        this.#mixer.settle()
        if (e.source !== 'ai' || !this.#streamed) this.#voice.stop()
        this.#showBubble(e.text)
        this.#bubbleUntil = now + bubbleTime(e.text)
        if (!this.#quiet) {
          if (e.source === 'ai' && this.#streamed) this.#voice.finish()
          else this.#voice.speak(e.text, e.lang)
        }
        this.#streamed = ''
    }
  }

  #showBubble(text: string | null): void {
    this.#bubbleUntil = Infinity
    if (text === null) this.#streamed = ''
    this.#onBubble(text)
  }
}
