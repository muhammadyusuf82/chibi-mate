export type Reply<Out> = { id: number; output: Out } | { id: number; error: string }

/** The process that holds a model. */
export interface Child<In, Out> {
  postMessage(m: { id: number; input: In }): void
  onMessage(cb: (r: Reply<Out>) => void): void
  onExit(cb: () => void): void
  kill(): void
}

const IDLE_MS = 10 * 60_000

/** A model in a separate process, which lives only while it is needed: it takes hundreds of megabytes. */
export class ModelProcess<In, Out> {
  #spawn: () => Child<In, Out>
  #child: Child<In, Out> | null = null
  #waiting = new Map<number, { resolve: (out: Out) => void; reject: (e: Error) => void }>()
  #nextId = 1
  #idle: NodeJS.Timeout | undefined

  constructor(spawn: () => Child<In, Out>) {
    this.#spawn = spawn
  }

  /** Starts loading the model, so that it is ready by the time it is needed. */
  warm(): void {
    this.#running()
  }

  ask(input: In): Promise<Out> {
    const child = this.#running()
    const id = this.#nextId++
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject })
      child.postMessage({ id, input })
    })
  }

  dispose(): void {
    clearTimeout(this.#idle)
    this.#child?.kill()
  }

  #running(): Child<In, Out> {
    clearTimeout(this.#idle)
    this.#idle = setTimeout(() => this.dispose(), IDLE_MS)
    return this.#child ??= this.#start()
  }

  #start(): Child<In, Out> {
    const child = this.#spawn()
    child.onMessage(r => {
      const waiting = this.#waiting.get(r.id)
      this.#waiting.delete(r.id)
      if ('error' in r) waiting?.reject(new Error(r.error))
      else waiting?.resolve(r.output)
    })
    child.onExit(() => {
      if (this.#child !== child) return
      this.#child = null
      for (const w of this.#waiting.values()) w.reject(new Error('The model process has stopped'))
      this.#waiting.clear()
    })
    return child
  }
}
