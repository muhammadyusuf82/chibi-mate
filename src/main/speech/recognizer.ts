export type Reply = { id: number; text: string } | { id: number; error: string }

/** The process that holds the speech model. */
export interface Child {
  postMessage(m: { id: number; pcm: Float32Array }): void
  onMessage(cb: (r: Reply) => void): void
  onExit(cb: () => void): void
  kill(): void
}

const IDLE_MS = 10 * 60_000

/** Turns speech into text in a separate process, which lives only while people talk. */
export class Recognizer {
  #spawn: () => Child
  #child: Child | null = null
  #waiting = new Map<number, { resolve: (text: string) => void; reject: (e: Error) => void }>()
  #nextId = 1
  #idle: NodeJS.Timeout | undefined

  constructor(spawn: () => Child) {
    this.#spawn = spawn
  }

  /** Starts loading the model, so that it is ready by the time the phrase ends. */
  warm(): void {
    this.#running()
  }

  transcribe(pcm: Float32Array): Promise<string> {
    const child = this.#running()
    const id = this.#nextId++
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject })
      child.postMessage({ id, pcm })
    })
  }

  dispose(): void {
    clearTimeout(this.#idle)
    this.#child?.kill()
  }

  #running(): Child {
    clearTimeout(this.#idle)
    this.#idle = setTimeout(() => this.dispose(), IDLE_MS)
    return this.#child ??= this.#start()
  }

  #start(): Child {
    const child = this.#spawn()
    child.onMessage(r => {
      const waiting = this.#waiting.get(r.id)
      this.#waiting.delete(r.id)
      if ('error' in r) waiting?.reject(new Error(r.error))
      else waiting?.resolve(r.text)
    })
    child.onExit(() => {
      if (this.#child !== child) return
      this.#child = null
      for (const w of this.#waiting.values()) w.reject(new Error('The speech process has stopped'))
      this.#waiting.clear()
    })
    return child
  }
}
