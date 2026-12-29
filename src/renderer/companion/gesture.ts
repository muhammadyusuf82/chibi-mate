export type GestureEvent = 'click' | 'dragStart' | 'dragEnd' | 'talkStart' | 'talkEnd'

const DRAG_DISTANCE = 6
const HOLD_MS = 350

/** One mouse button, three meanings: click, drag, or hold still to talk. The first one recognised wins. */
export class Gesture {
  #emit: (e: GestureEvent) => void
  #start: { x: number; y: number; t: number } | null = null
  #mode: 'pending' | 'drag' | 'talk' = 'pending'

  constructor(emit: (e: GestureEvent) => void) {
    this.#emit = emit
  }

  down(x: number, y: number, t: number): void {
    this.#start = { x, y, t }
    this.#mode = 'pending'
  }

  move(x: number, y: number, t: number): void {
    this.tick(t)
    if (!this.#start || this.#mode !== 'pending') return
    if (Math.hypot(x - this.#start.x, y - this.#start.y) >= DRAG_DISTANCE) {
      this.#mode = 'drag'
      this.#emit('dragStart')
    }
  }

  /** Call regularly while the button is down. */
  tick(t: number): void {
    if (!this.#start || this.#mode !== 'pending' || t - this.#start.t < HOLD_MS) return
    this.#mode = 'talk'
    this.#emit('talkStart')
  }

  up(t: number): void {
    this.tick(t)
    if (!this.#start) return
    this.#start = null
    this.#emit(this.#mode === 'drag' ? 'dragEnd' : this.#mode === 'talk' ? 'talkEnd' : 'click')
  }
}
