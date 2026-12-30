import type { Clip } from '../../shared/bridge'
import type { SpeechState } from '../../shared/settings'
import { ensureModel, GIGA_AM, isInstalled, SUPERTONIC, type ModelSource } from './model'
import { ModelProcess } from './modelProcess'
import { spawnModelProcess } from './process'
import type { VoiceOrder } from './speaker'

/** A model on disk plus the process that uses it. */
export class ModelService<In, Out> {
  readonly process: ModelProcess<In, Out>
  #dir: string
  #source: ModelSource
  #state: SpeechState = { phase: 'download', done: 0, total: 1 }
  #listeners = new Set<(s: SpeechState) => void>()
  #abort: AbortController | null = null

  constructor(dir: string, source: ModelSource, script: string) {
    this.#dir = dir
    this.#source = source
    this.process = new ModelProcess(() => spawnModelProcess<In, Out>(script, dir))
    if (isInstalled(dir, source.files)) this.#state = { phase: 'ready' }
  }

  get state(): SpeechState { return this.#state }
  onChange(f: (s: SpeechState) => void): void { this.#listeners.add(f) }

  /** Downloads the model unless it is here already. A failed attempt can be repeated and goes on where it stopped. */
  async prepare(): Promise<void> {
    if (this.#abort || this.#state.phase === 'ready') return
    this.#abort = new AbortController()
    this.#set({ phase: 'download', done: 0, total: 1 })
    try {
      await ensureModel(this.#dir, this.#source, p => this.#set(p), this.#abort.signal)
      this.#set({ phase: 'ready' })
    } catch (e) {
      console.error('Model:', e)
      this.#set({ phase: 'failed' })
    } finally {
      this.#abort = null
    }
  }

  dispose(): void {
    this.#abort?.abort()
    this.process.dispose()
  }

  #set(s: SpeechState): void {
    this.#state = s
    for (const f of this.#listeners) f(s)
  }
}

export type Hearing = ModelService<Float32Array, string>
export type VoiceService = ModelService<VoiceOrder, Clip>
export const createHearing = (dir: string): Hearing => new ModelService(dir, GIGA_AM, 'speech.js')
export const createVoiceService = (dir: string): VoiceService => new ModelService(dir, SUPERTONIC, 'voice.js')
