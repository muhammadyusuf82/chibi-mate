import { ensureModel, isInstalled } from './model'
import { spawnSpeechProcess } from './process'
import { Recognizer } from './recognizer'

export type SpeechState = { phase: 'download' | 'unpack'; done: number; total: number } | { phase: 'ready' } | { phase: 'failed' }

/** The speech model on disk plus the process that uses it. */
export class SpeechService {
  readonly recognizer: Recognizer
  #dir: string
  #state: SpeechState = { phase: 'download', done: 0, total: 1 }
  #listeners = new Set<(s: SpeechState) => void>()
  #abort: AbortController | null = null

  constructor(dir: string) {
    this.#dir = dir
    this.recognizer = new Recognizer(() => spawnSpeechProcess(dir))
    if (isInstalled(dir)) this.#state = { phase: 'ready' }
  }

  get state(): SpeechState { return this.#state }
  onChange(f: (s: SpeechState) => void): void { this.#listeners.add(f) }

  /** Downloads the model unless it is here already. A failed attempt can be repeated and goes on where it stopped. */
  async prepare(): Promise<void> {
    if (this.#abort || this.#state.phase === 'ready') return
    this.#abort = new AbortController()
    this.#set({ phase: 'download', done: 0, total: 1 })
    try {
      await ensureModel(this.#dir, p => this.#set(p), this.#abort.signal)
      this.#set({ phase: 'ready' })
    } catch (e) {
      console.error('Speech model:', e)
      this.#set({ phase: 'failed' })
    } finally {
      this.#abort = null
    }
  }

  dispose(): void {
    this.#abort?.abort()
    this.recognizer.dispose()
  }

  #set(s: SpeechState): void {
    this.#state = s
    for (const f of this.#listeners) f(s)
  }
}
